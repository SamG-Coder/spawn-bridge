//! Presses texels into the blocks that graphics cards of computers read: BC7 for colours, BC5 for two channels of data,
//! and reads them again.
//!
//! BC7 takes one line through the colours of a block (mode 6). Where that is not close enough, the block is divided
//! into two parts with a line for each (modes 1 and 3), in the divisions that promise the most.

pub const BLOCK: usize = 16;
/// Texels along a side.
pub const SIDE: usize = 4;

type Texels = [[f32; 16]; 4];

/// Squared error of a block below which nothing better is looked for: less than one and a half steps for each channel
/// of each texel.
const CLOSE: f32 = 2. * 48.;
/// Divisions that are tried as a whole. More of them, and more tries for the ends of a line, take twice as long for 0.3
/// dB.
const TRIED: usize = 1;
const TRIES: usize = 2;

const WEIGHTS_2: [i32; 4] = [0, 21, 43, 64];
const WEIGHTS_3: [i32; 8] = [0, 9, 18, 27, 37, 46, 55, 64];
const WEIGHTS_4: [i32; 16] = [0, 4, 9, 13, 17, 21, 26, 30, 34, 38, 43, 47, 51, 55, 60, 64];

/// Which texels belong to the second part, for each of the 64 ways to divide a block, texel 0 in the lowest bit.
const DIVISIONS: [u16; 64] = [
    0xcccc, 0x8888, 0xeeee, 0xecc8, 0xc880, 0xfeec, 0xfec8, 0xec80, 0xc800, 0xffec, 0xfe80, 0xe800, 0xffe8, 0xff00,
    0xfff0, 0xf000, 0xf710, 0x008e, 0x7100, 0x08ce, 0x008c, 0x7310, 0x3100, 0x8cce, 0x088c, 0x3110, 0x6666, 0x366c,
    0x17e8, 0x0ff0, 0x718e, 0x399c, 0xaaaa, 0xf0f0, 0x5a5a, 0x33cc, 0x3c3c, 0x55aa, 0x9696, 0xa55a, 0x73ce, 0x13c8,
    0x324c, 0x3bdc, 0x6996, 0xc33c, 0x9966, 0x0660, 0x0272, 0x04e4, 0x4e40, 0x2720, 0xc936, 0x936c, 0x39c6, 0x639c,
    0x9336, 0x9cc6, 0x817e, 0xe718, 0xccf0, 0x0fcc, 0x7744, 0xee22,
];
/// The texel of the second part whose index has a bit less.
const ANCHORS: [u8; 64] = [
    15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 2, 8, 2, 2, 8, 8, 15, 2, 8, 2, 2, 8, 8, 2, 2,
    15, 15, 6, 8, 2, 8, 15, 15, 2, 8, 2, 2, 2, 15, 15, 6, 6, 2, 6, 8, 15, 15, 2, 2, 15, 15, 15, 15, 15, 2, 2, 15,
];

struct Bits(u128, u32);

impl Bits {
    fn put(&mut self, value: u32, bits: u32) {
        self.0 |= u128::from(value) << self.1;
        self.1 += bits;
    }
}

/// How the ends of a line are stored.
#[derive(Clone, Copy, PartialEq)]
enum Ends {
    /// Seven bits and a last one for all channels of an end.
    Seven,
    /// Six bits and a last one for both ends.
    Six,
}

/// A line through some texels: its ends as they are stored and as they are read, and the place of each texel on it.
#[derive(Clone, Copy)]
struct Line {
    stored: [[i32; 4]; 2],
    last: [i32; 2],
    index: [u8; 16],
    error: f32,
}

const FAR: Line = Line { stored: [[0; 4]; 2], last: [0; 2], index: [0; 16], error: f32::MAX };

/// The ends of the longest axis through the texels of a part. `count` channels matter.
fn axis(texels: &Texels, part: u16, count: usize) -> [[f32; 4]; 2] {
    let inside = |i: usize| f32::from(u8::from(part >> i & 1 != 0));
    let number = part.count_ones() as f32;
    let mut mean = [0f32; 4];
    for k in 0..count {
        mean[k] = (0..16).map(|i| texels[k][i] * inside(i)).sum::<f32>() / number;
    }
    let mut spread = [[0f32; 4]; 4];
    for a in 0..count {
        for b in a..count {
            let sum: f32 = (0..16).map(|i| (texels[a][i] - mean[a]) * (texels[b][i] - mean[b]) * inside(i)).sum();
            (spread[a][b], spread[b][a]) = (sum, sum);
        }
    }
    let way = longest(&spread, count);
    let (mut low, mut high) = (0f32, 0f32);
    for i in (0..16).filter(|i| part >> i & 1 != 0) {
        let at: f32 = (0..count).map(|k| (texels[k][i] - mean[k]) * way[k]).sum();
        (low, high) = (low.min(at), high.max(at));
    }
    [low, high].map(|at| std::array::from_fn(|k| (mean[k] + at * way[k]).clamp(0., 255.)))
}

/// The direction of length one in which the values vary most.
fn longest(spread: &[[f32; 4]; 4], count: usize) -> [f32; 4] {
    let widest = (0..count).max_by(|&a, &b| spread[a][a].total_cmp(&spread[b][b])).unwrap_or(0);
    let mut way = spread[widest];
    for _ in 0..6 {
        let next: [f32; 4] = std::array::from_fn(|a| (0..4).map(|b| spread[a][b] * way[b]).sum());
        let most = next.iter().fold(0f32, |m, v| m.max(v.abs()));
        if most < 1e-9 {
            break;
        }
        way = next.map(|v| v / most);
    }
    let length = way.iter().map(|v| v * v).sum::<f32>().sqrt();
    if length < 1e-9 { [0.; 4] } else { way.map(|v| v / length) }
}

/// Rounds both ends to what can be stored. Returns what is stored and what a card reads from it.
fn round(ends: &[[f32; 4]; 2], kind: Ends, count: usize) -> ([[i32; 4]; 2], [i32; 2], [[i32; 4]; 2]) {
    let whole = |v: f32| (v + 0.5).floor() as i32;
    match kind {
        Ends::Seven => {
            let mut result = ([[0; 4]; 2], [0; 2], [[0; 4]; 2]);
            for e in 0..2 {
                let mut best = f32::MAX;
                for last in 0..2 {
                    let stored: [i32; 4] =
                        std::array::from_fn(|k| whole((ends[e][k] - last as f32) / 2.).clamp(0, 127));
                    let read = stored.map(|q| q << 1 | last);
                    let error: f32 = (0..count).map(|k| (read[k] as f32 - ends[e][k]).powi(2)).sum();
                    if error < best {
                        best = error;
                        (result.0[e], result.1[e], result.2[e]) = (stored, last, read);
                    }
                }
            }
            result
        }
        Ends::Six => {
            let mut result = ([[0; 4]; 2], [0; 2], [[0; 4]; 2]);
            let mut best = f32::MAX;
            for last in 0..2 {
                let seven = |v: f32| whole((v * 127. / 255. - last as f32) / 2.).clamp(0, 63);
                let stored = ends.map(|end| end.map(seven));
                let read = stored.map(|end| end.map(|q| (q << 1 | last) << 1 | (q << 1 | last) >> 6));
                let all = (0..2).flat_map(|e| (0..count).map(move |k| (e, k)));
                let error: f32 = all.map(|(e, k)| (read[e][k] as f32 - ends[e][k]).powi(2)).sum();
                if error < best {
                    best = error;
                    result = (stored, [last; 2], read);
                }
            }
            result
        }
    }
}

/// Finds the best line for a part of a block with `N` places on it.
fn line<const N: usize>(texels: &Texels, part: u16, kind: Ends, weights: &[i32; N], count: usize) -> Line {
    let mut ends = axis(texels, part, count);
    let mut best = FAR;
    for _ in 0..TRIES {
        let (stored, last, read) = round(&ends, kind, count);
        let from: [f32; 4] = read[0].map(|v| v as f32);
        let way: [f32; 4] = std::array::from_fn(|k| if k < count { (read[1][k] - read[0][k]) as f32 } else { 0. });
        let long = way.iter().map(|v| v * v).sum::<f32>().max(1e-9);
        let palette: [[f32; 4]; N] = std::array::from_fn(|n| {
            std::array::from_fn(|k| ((read[0][k] * (64 - weights[n]) + read[1][k] * weights[n] + 32) >> 6) as f32)
        });
        let mut at = [0f32; 16];
        for k in 0..count {
            for i in 0..16 {
                at[i] += (texels[k][i] - from[k]) * way[k];
            }
        }
        let mut index = [0u8; 16];
        let mut error = 0.;
        // Sums for the ends that fit these places best.
        let (mut aa, mut ab, mut bb) = (0f32, 0f32, 0f32);
        let (mut a, mut b) = ([0f32; 4], [0f32; 4]);
        for i in (0..16).filter(|i| part >> i & 1 != 0) {
            let n = ((at[i] / long * (N - 1) as f32 + 0.5) as usize).min(N - 1);
            index[i] = n as u8;
            let share = weights[n] as f32 / 64.;
            aa += (1. - share) * (1. - share);
            ab += (1. - share) * share;
            bb += share * share;
            for k in 0..count {
                error += (palette[n][k] - texels[k][i]).powi(2);
                a[k] += (1. - share) * texels[k][i];
                b[k] += share * texels[k][i];
            }
        }
        if error < best.error {
            best = Line { stored, last, index, error };
        }
        let whole = aa * bb - ab * ab;
        if error == 0. || whole < 1e-4 {
            break;
        }
        for k in 0..count {
            ends[0][k] = ((a[k] * bb - b[k] * ab) / whole).clamp(0., 255.);
            ends[1][k] = ((b[k] * aa - a[k] * ab) / whole).clamp(0., 255.);
        }
    }
    best
}

/// Turns a line round if its first texel stands in the upper half, because that bit is not stored.
fn settle(line: &mut Line, first: usize, places: u8) {
    if line.index[first] >= places / 2 {
        line.stored.swap(0, 1);
        line.last.swap(0, 1);
        line.index.iter_mut().for_each(|i| *i = places - 1 - *i);
    }
}

fn mode_6(mut line: Line) -> [u8; BLOCK] {
    settle(&mut line, 0, 16);
    let mut bits = Bits(0, 0);
    bits.put(1 << 6, 7);
    for k in 0..4 {
        (0..2).for_each(|e| bits.put(line.stored[e][k] as u32, 7));
    }
    (0..2).for_each(|e| bits.put(line.last[e] as u32, 1));
    (0..16).for_each(|i| bits.put(u32::from(line.index[i]), if i == 0 { 3 } else { 4 }));
    bits.0.to_le_bytes()
}

/// Modes 1 and 3.
fn divided(mode: u32, division: usize, mut lines: [Line; 2]) -> [u8; BLOCK] {
    let (places, end_bits, index_bits) = if mode == 1 { (8, 6, 3) } else { (4, 7, 2) };
    let anchor = usize::from(ANCHORS[division]);
    settle(&mut lines[0], 0, places);
    settle(&mut lines[1], anchor, places);
    let mut bits = Bits(0, 0);
    bits.put(1 << mode, mode + 1);
    bits.put(division as u32, 6);
    for k in 0..3 {
        for line in &lines {
            (0..2).for_each(|e| bits.put(line.stored[e][k] as u32, end_bits));
        }
    }
    for line in &lines {
        (0..if mode == 1 { 1 } else { 2 }).for_each(|e| bits.put(line.last[e] as u32, 1));
    }
    for i in 0..16 {
        let line = &lines[usize::from(DIVISIONS[division] >> i & 1)];
        bits.put(u32::from(line.index[i]), if i == 0 || i == anchor { index_bits - 1 } else { index_bits });
    }
    bits.0.to_le_bytes()
}

/// The divisions whose two parts lie closest to a line each, the best first.
fn divisions(texels: &Texels) -> [usize; TRIED] {
    let mean: [f32; 3] = std::array::from_fn(|k| texels[k].iter().sum::<f32>() / 16.);
    // Each texel with its products, seen from the middle.
    const PAIRS: [(usize, usize); 6] = [(0, 0), (1, 1), (2, 2), (0, 1), (0, 2), (1, 2)];
    let own: [[f32; 9]; 16] = std::array::from_fn(|i| {
        let d: [f32; 3] = std::array::from_fn(|k| texels[k][i] - mean[k]);
        std::array::from_fn(|n| if n < 3 { d[n] } else { d[PAIRS[n - 3].0] * d[PAIRS[n - 3].1] })
    });
    let mut all = [0f32; 9];
    own.iter().for_each(|o| (0..9).for_each(|n| all[n] += o[n]));
    let rest = |sum: &[f32; 9], number: f32| {
        let mut spread = [[0f32; 4]; 4];
        for (n, &(a, b)) in PAIRS.iter().enumerate() {
            let value = sum[n + 3] - sum[a] * sum[b] / number;
            (spread[a][b], spread[b][a]) = (value, value);
        }
        let way = longest(&spread, 3);
        let along: f32 = (0..3).map(|a| way[a] * (0..3).map(|b| spread[a][b] * way[b]).sum::<f32>()).sum();
        spread[0][0] + spread[1][1] + spread[2][2] - along
    };
    let mut best = [(f32::MAX, 0); TRIED];
    for (n, &part) in DIVISIONS.iter().enumerate() {
        let mut second = [0f32; 9];
        for (i, o) in own.iter().enumerate() {
            if part >> i & 1 != 0 {
                (0..9).for_each(|n| second[n] += o[n]);
            }
        }
        let first = std::array::from_fn(|n| all[n] - second[n]);
        let number = part.count_ones() as f32;
        let error = rest(&first, 16. - number) + rest(&second, number);
        if error < best[TRIED - 1].0 {
            best[TRIED - 1] = (error, n);
            best.sort_by(|a, b| a.0.total_cmp(&b.0));
        }
    }
    best.map(|b| b.1)
}

/// One block of colours. Alpha counts only if `has_alpha`; whatever comes out for it otherwise is not to be read.
pub fn bc7(texels: &[[u8; 4]; 16], has_alpha: bool) -> [u8; BLOCK] {
    let texels: Texels = std::array::from_fn(|k| std::array::from_fn(|i| f32::from(texels[i][k])));
    let count = if has_alpha { 4 } else { 3 };
    let one = line(&texels, u16::MAX, Ends::Seven, &WEIGHTS_4, count);
    let is_solid = texels[3].iter().all(|&a| a == 255.);
    if one.error <= CLOSE || has_alpha && !is_solid {
        return mode_6(one);
    }
    let mut best = (one.error, 6, 0, [one; 2]);
    for division in divisions(&texels) {
        let parts = [!DIVISIONS[division], DIVISIONS[division]];
        let one = parts.map(|p| line(&texels, p, Ends::Six, &WEIGHTS_3, 3));
        let three = parts.map(|p| line(&texels, p, Ends::Seven, &WEIGHTS_2, 3));
        for (mode, lines) in [(1, one), (3, three)] {
            let error = lines[0].error + lines[1].error;
            if error < best.0 {
                best = (error, mode, division, lines);
            }
        }
    }
    if best.1 == 6 { mode_6(best.3[0]) } else { divided(best.1, best.2, best.3) }
}

/// One channel of 16 texels: two ends and eight places on the line between them.
fn bc4(texels: [u8; 16]) -> [u8; 8] {
    let texels = texels.map(i32::from);
    let (low, high) = texels.iter().fold((255, 0), |(a, b), &v| (a.min(v), b.max(v)));
    if low == high {
        return ((high | low << 8) as u64).to_le_bytes();
    }
    // Steps from the high end down, and the squared error in sevenths, as exact as the card is.
    let press = |high: i32, low: i32| {
        let way = high - low;
        let share = 7. / way as f32;
        let steps = texels.map(|v| (((high - v) as f32 * share + 0.5) as i32).clamp(0, 7));
        let error: i32 = (0..16).map(|i| (7 * (high - texels[i]) - way * steps[i]).pow(2)).sum();
        (error, high, low, steps)
    };
    let mut best = press(high, low);
    // With more than eight values in a row the best ends often lie a little inside.
    if high - low > 7 {
        let inward = (high - low) / 16 + 1;
        for (a, b) in [(inward, 0), (0, inward), (inward, inward)] {
            let next = press(high - a, low + b);
            if next.0 < best.0 {
                best = next;
            }
        }
    }
    let (_, high, low, steps) = best;
    // Place 0 is the high end, 1 the low one, 2 to 7 lie between them.
    let places = steps.iter().rev().fold(0, |bits, &s| bits << 3 | [0, 2, 3, 4, 5, 6, 7, 1][s as usize]);
    (high as u64 | (low as u64) << 8 | places << 16).to_le_bytes()
}

pub fn bc5(texels: &[[u8; 2]; 16]) -> [u8; BLOCK] {
    let channel = |k: usize| bc4(std::array::from_fn(|i| texels[i][k]));
    let mut block = [0; BLOCK];
    block[..8].copy_from_slice(&channel(0));
    block[8..].copy_from_slice(&channel(1));
    block
}

/// Takes the lowest bits of a block, one group after another.
fn taken(bits: &mut u128, count: u32) -> i32 {
    let value = *bits & ((1 << count) - 1);
    *bits >>= count;
    value as i32
}

/// The texels of a block of colours in one of the modes that are written here. Any other gives nothing.
pub fn bc7_back(block: &[u8; BLOCK]) -> [[u8; 4]; 16] {
    let mut bits = u128::from_le_bytes(*block);
    let mode = bits.trailing_zeros();
    taken(&mut bits, mode.min(7) + 1);
    let (channels, end_bits, index_bits, weights): (usize, u32, u32, &[i32]) = match mode {
        1 => (3, 6, 3, &WEIGHTS_3),
        3 => (3, 7, 2, &WEIGHTS_2),
        6 => (4, 7, 4, &WEIGHTS_4),
        _ => return [[0; 4]; 16],
    };
    let parts = if mode == 6 { 1 } else { 2 };
    let division = if parts == 2 { taken(&mut bits, 6) as usize } else { 0 };
    let mut ends = [[[255; 4]; 2]; 2];
    for k in 0..channels {
        for part in 0..parts {
            (0..2).for_each(|e| ends[part][e][k] = taken(&mut bits, end_bits));
        }
    }
    for own in ends.iter_mut().take(parts) {
        let last = if mode == 1 { [taken(&mut bits, 1); 2] } else { [0; 2].map(|_| taken(&mut bits, 1)) };
        for e in 0..2 {
            for value in own[e].iter_mut().take(channels) {
                *value = *value << 1 | last[e];
                // Seven bits become eight by repeating the first one.
                *value = if mode == 1 { *value << 1 | *value >> 6 } else { *value };
            }
        }
    }
    std::array::from_fn(|i| {
        let part = if parts == 2 { usize::from(DIVISIONS[division] >> i & 1) } else { 0 };
        let is_short = i == 0 || parts == 2 && i == usize::from(ANCHORS[division]);
        let weight = weights[taken(&mut bits, index_bits - u32::from(is_short)) as usize];
        let [a, b] = ends[part];
        std::array::from_fn(|k| ((a[k] * (64 - weight) + b[k] * weight + 32) >> 6) as u8)
    })
}

/// One channel of a block of data.
fn bc4_back(block: &[u8]) -> [u8; 16] {
    let [a, b] = [block[0], block[1]].map(i32::from);
    let places = block[2..8].iter().rev().fold(0u64, |bits, &byte| bits << 8 | u64::from(byte));
    std::array::from_fn(|i| {
        let place = (places >> (3 * i) & 7) as i32;
        (match place {
            0 => a,
            1 => b,
            _ if a > b => ((8 - place) * a + (place - 1) * b + 3) / 7,
            6 => 0,
            7 => 255,
            _ => ((6 - place) * a + (place - 1) * b + 2) / 5,
        }) as u8
    })
}

pub fn bc5_back(block: &[u8; BLOCK]) -> [[u8; 2]; 16] {
    let [x, y] = [bc4_back(&block[..8]), bc4_back(&block[8..])];
    std::array::from_fn(|i| [x[i], y[i]])
}
