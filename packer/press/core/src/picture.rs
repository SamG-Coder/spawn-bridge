//! A picture on its way into blocks, with all its smaller levels, and the way back for cards that do not know blocks.

use crate::blocks::{BLOCK, SIDE, bc5, bc5_back, bc7, bc7_back};

/// What the texels of a picture are. That says how smaller levels are made, and which blocks they become.
#[derive(Clone, Copy, PartialEq)]
pub enum Use {
    /// Colours in sRGB, with what shines through in alpha. They are added up as light. BC7.
    Color,
    /// Four numbers that have nothing to do with each other. BC7.
    Data,
    /// Normals, of which x and y are kept. They keep their length. BC5.
    Normal,
}

impl Use {
    pub fn from(number: u32) -> Self {
        [Self::Color, Self::Data, Self::Normal][number.min(2) as usize]
    }
}

/// What a texel counts at least in a smaller level, so that colours are there even where nothing is to be seen.
const LEAST: f32 = 1e-3;

/// The light that a byte in sRGB stands for.
fn light(byte: u8) -> f32 {
    let c = f64::from(byte) / 255.;
    (if c <= 0.04045 { c / 12.92 } else { ((c + 0.055) / 1.055).powf(2.4) }) as f32
}

fn srgb(light: f32) -> f32 {
    if light <= 0.003_130_8 { light * 12.92 } else { 1.055 * light.powf(1. / 2.4) - 0.055 }
}

pub struct Picture {
    pub width: usize,
    pub height: usize,
    kind: Use,
    has_alpha: bool,
    /// The level whose blocks come next, and its texels as sums that are not rounded.
    texels: Vec<[u8; 4]>,
    sums: Vec<[f32; 4]>,
    /// Rows of blocks of this level that are done.
    done: usize,
    pub blocks: Vec<u8>,
}

impl Picture {
    pub fn new(width: usize, height: usize, kind: Use, texels: &[u8]) -> Self {
        let texels: Vec<[u8; 4]> = texels.chunks_exact(4).map(|t| [t[0], t[1], t[2], t[3]]).collect();
        let table: [f32; 256] = std::array::from_fn(|i| light(i as u8));
        let sum = |t: &[u8; 4]| match kind {
            Use::Color => {
                let share = (f32::from(t[3]) / 255.).max(LEAST);
                [table[t[0] as usize] * share, table[t[1] as usize] * share, table[t[2] as usize] * share, share]
            }
            Use::Data => t.map(|v| f32::from(v) / 255.),
            Use::Normal => {
                let [x, y] = [t[0], t[1]].map(|v| f32::from(v) / 127.5 - 1.);
                [x, y, (1. - x * x - y * y).max(0.).sqrt(), 0.]
            }
        };
        let sums = texels.iter().map(sum).collect();
        let has_alpha = kind != Use::Normal && texels.iter().any(|t| t[3] != 255);
        Self { width, height, kind, has_alpha, texels, sums, done: 0, blocks: Vec::new() }
    }

    fn texel(&self, sum: &[f32; 4]) -> [u8; 4] {
        let byte = |v: f32| (v * 255. + 0.5).clamp(0., 255.) as u8;
        let [x, y, z, w] = *sum;
        match self.kind {
            Use::Color => [byte(srgb(x / w)), byte(srgb(y / w)), byte(srgb(z / w)), byte(w)],
            Use::Data => sum.map(byte),
            Use::Normal => {
                let length = (x * x + y * y + z * z).sqrt().max(1e-9);
                [byte(0.5 + x / length / 2.), byte(0.5 + y / length / 2.), 0, 0]
            }
        }
    }

    /// Presses so many rows of blocks more. Returns whether there are others: one level follows another down to a
    /// single texel.
    pub fn step(&mut self, rows: usize) -> bool {
        let [across, down] = [self.width, self.height].map(|side| side.div_ceil(SIDE));
        for row in self.done..(self.done + rows).min(down) {
            for column in 0..across {
                // Blocks at the edges of small levels go on with the last texel.
                let block: [[u8; 4]; 16] = std::array::from_fn(|i| {
                    let x = (column * SIDE + i % SIDE).min(self.width - 1);
                    let y = (row * SIDE + i / SIDE).min(self.height - 1);
                    self.texels[y * self.width + x]
                });
                self.blocks.extend(match self.kind {
                    Use::Normal => bc5(&block.map(|t| [t[0], t[1]])),
                    _ => bc7(&block, self.has_alpha),
                });
            }
        }
        self.done += rows;
        if self.done < down {
            return true;
        }
        if self.width == 1 && self.height == 1 {
            return false;
        }
        self.shrink();
        true
    }

    /// Goes on to the next level, which is half as wide and high, rounded down. Each of its texels is the mean of the
    /// area that it covers, whose edges may go through the middle of a texel.
    fn shrink(&mut self) {
        let (width, height) = ((self.width / 2).max(1), (self.height / 2).max(1));
        let (across, down) = (cover(self.width, width), cover(self.height, height));
        let mut sums = Vec::with_capacity(width * height);
        for rows in &down {
            for columns in &across {
                let mut sum = [0f32; 4];
                for &(y, share) in rows {
                    for &(x, part) in columns {
                        let own = &self.sums[y * self.width + x];
                        (0..4).for_each(|k| sum[k] += own[k] * share * part);
                    }
                }
                sums.push(sum);
            }
        }
        (self.width, self.height, self.done) = (width, height, 0);
        self.texels = sums.iter().map(|s| self.texel(s)).collect();
        self.sums = sums;
    }
}

/// For each of `few` texels those of `many` that it covers, and how much of it each of them is.
fn cover(many: usize, few: usize) -> Vec<Vec<(usize, f32)>> {
    let one = |i: usize| {
        // In parts of which `few` make a texel, and `many` one of the smaller level.
        let (from, until) = (i * many, (i + 1) * many);
        let covered = from / few..until.div_ceil(few);
        covered.map(|k| (k, (until.min((k + 1) * few) - from.max(k * few)) as f32 / many as f32)).collect()
    };
    (0..few).map(one).collect()
}

/// Some rows of blocks as texels with four bytes each. The third number of a normal is worked out.
pub fn unpress(blocks: &[u8], kind: Use, width: usize, height: usize, texels: &mut Vec<u8>) {
    let across = width.div_ceil(SIDE);
    texels.clear();
    texels.resize(4 * width * height, 0);
    for (n, block) in blocks.chunks_exact(BLOCK).enumerate() {
        let block: &[u8; BLOCK] = block.try_into().unwrap_or(&[0; BLOCK]);
        let own = if kind == Use::Normal { bc5_back(block).map(whole) } else { bc7_back(block) };
        let (left, top) = (n % across * SIDE, n / across * SIDE);
        for (i, texel) in own.iter().enumerate() {
            let (x, y) = (left + i % SIDE, top + i / SIDE);
            if x < width && y < height {
                texels[4 * (y * width + x)..][..4].copy_from_slice(texel);
            }
        }
    }
}

fn whole([x, y]: [u8; 2]) -> [u8; 4] {
    let [a, b] = [x, y].map(|v| f32::from(v) / 127.5 - 1.);
    [x, y, (127.5 * (1. + (1. - a * a - b * b).max(0.).sqrt()) + 0.5) as u8, 255]
}
