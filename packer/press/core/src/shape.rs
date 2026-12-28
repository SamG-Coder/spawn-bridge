//! A mesh as numbers of a game on one side, and as pressed bytes on the other.
//!
//! The bytes begin with `HEAD` words of four bytes each, which tell how large everything is and what a step means.
//! Behind them stand all faces, and then all corners, in one stream of the range coder.

use crate::coder::{Bookmark, Reader, Writer};
use crate::mesh::{Kind, Look, Mesh, NORMAL_BITS, PLACE_MOST, Wanted, normal, normal_back};
use std::collections::HashMap;

pub const HEAD: usize = 11;

/// The numbers of a mesh, one after the other. What a mesh does not have is empty.
#[derive(Default)]
pub struct Shape {
    pub places: Vec<f32>,
    pub normals: Vec<f32>,
    pub uvs: Vec<f32>,
    pub colors: Vec<f32>,
    pub faces: Vec<u32>,
}

/// How exact a mesh has to be: the steps of places and coordinates, and the bits of normals and colours.
pub struct Steps {
    pub place: f64,
    pub normal: u32,
    pub uv: f64,
    pub color: u32,
}

/// What stands in the head.
#[derive(Clone, Copy)]
struct Head {
    faces: u32,
    corners: u32,
    kind: Kind,
    low: [f32; 3],
    step: f32,
    uv_low: [f32; 2],
    uv_step: [f32; 2],
}

impl Head {
    fn words(&self) -> [u32; HEAD] {
        let k = &self.kind;
        let flags = u32::from(k.has_normals) | u32::from(k.uv.is_some()) << 1 | (k.channels as u32) << 2;
        let sizes = flags | k.shift << 8 | k.color_bits << 16 | k.cell << 24;
        let [x, y, z] = self.low.map(f32::to_bits);
        let ([u, v], [du, dv]) = (self.uv_low.map(f32::to_bits), self.uv_step.map(f32::to_bits));
        [self.faces, self.corners, sizes, x, y, z, self.step.to_bits(), u, v, du, dv]
    }

    fn from(words: [u32; HEAD]) -> Self {
        let float = |k: usize| f32::from_bits(words[k]);
        let sizes = words[2];
        let uv_step = [float(9), float(10)];
        let kind = Kind {
            has_normals: sizes & 1 != 0,
            uv: (sizes & 2 != 0).then(|| aspect(uv_step)),
            channels: (sizes >> 2 & 7).min(4) as usize,
            shift: (sizes >> 8 & 255).min(NORMAL_BITS - 1),
            color_bits: (sizes >> 16 & 255).clamp(1, 16),
            cell: (sizes >> 24).min(20),
        };
        let [faces, corners] = [words[0], words[1]];
        Self { faces, corners, kind, low: [3, 4, 5].map(float), step: float(6), uv_low: [7, 8].map(float), uv_step }
    }
}

fn aspect(step: [f32; 2]) -> f64 {
    f64::from(step[0]) / f64::from(step[1])
}

/// The smallest value of a column, and the step in which all of it can be told: a power of two, `least` if that is
/// enough.
fn reach(values: &[f32], columns: usize, k: usize, least: f64) -> (f64, f64) {
    let all = values.iter().skip(k).step_by(columns).map(|&v| f64::from(v));
    let (low, high) = all.fold((f64::MAX, f64::MIN), |(a, b), v| (a.min(v), b.max(v)));
    let mut step = least.log2().floor().exp2();
    while (high - low) / step > f64::from(PLACE_MOST - 1) {
        step *= 2.;
    }
    (low, step)
}

/// Presses a mesh. `channels` is how many numbers a colour has.
pub fn press(shape: &Shape, channels: usize, steps: &Steps) -> Vec<u8> {
    let count = shape.places.len() / 3;
    let axes = [0, 1, 2].map(|k| reach(&shape.places, 3, k, steps.place));
    let step = axes.iter().fold(0f64, |most, a| most.max(a.1));
    // On whole steps, so that meshes that touch each other still do.
    let low = axes.map(|(low, _)| (low / step).floor() * step);
    let has_uvs = !shape.uvs.is_empty();
    let sides = [0, 1].map(|k| if has_uvs { reach(&shape.uvs, 2, k, steps.uv) } else { (0., 1.) });
    let (uv_step, uv_low) = (sides.map(|s| s.1), sides.map(|(low, step)| (low / step).floor() * step));
    let whole = |v: f32, low: f64, step: f64| (((f64::from(v) - low) / step + 0.5).floor() as i32).clamp(0, PLACE_MOST);
    let most = f64::from((1u32 << steps.color) - 1);

    let places: Vec<[i32; 3]> =
        shape.places.chunks_exact(3).map(|p| std::array::from_fn(|k| whole(p[k], low[k], step))).collect();
    let looks: Vec<Look> = (0..count)
        .map(|c| Look {
            normal: shape.normals.get(3 * c..3 * c + 3).map_or([0; 2], |n| normal([0, 1, 2].map(|k| f64::from(n[k])))),
            uv: shape
                .uvs
                .get(2 * c..2 * c + 2)
                .map_or([0; 2], |uv| [0, 1].map(|k| whole(uv[k], uv_low[k], uv_step[k]))),
            color: std::array::from_fn(|k| match shape.colors.get(channels * c + k) {
                Some(&v) if k < channels => (f64::from(v).clamp(0., 1.) * most + 0.5).floor() as i32,
                _ => 0,
            }),
        })
        .collect();
    let faces: Vec<[u32; 3]> = shape.faces.chunks_exact(3).map(|f| [f[0], f[1], f[2]]).collect();

    // Half as long as an edge is: larger cells find a little more, but take much longer.
    let length = |f: &[u32; 3]| {
        let [a, b] = [f[0], f[1]].map(|c| places[c as usize]);
        (0..3).map(|k| f64::from(a[k] - b[k]).powi(2)).sum::<f64>().sqrt()
    };
    let mean = faces.iter().map(length).sum::<f64>() / faces.len().max(1) as f64;
    let mut head = Head {
        faces: faces.len() as u32,
        corners: 0,
        kind: Kind {
            has_normals: !shape.normals.is_empty(),
            shift: NORMAL_BITS - steps.normal,
            uv: has_uvs.then(|| aspect(uv_step.map(|s| s as f32))),
            channels,
            color_bits: steps.color,
            cell: (mean / 2.).max(1.).log2().round() as u32,
        },
        low: low.map(|v| v as f32),
        step: step as f32,
        uv_low: uv_low.map(|v| v as f32),
        uv_step: uv_step.map(|v| v as f32),
    };
    let mut writer = Writer::default();
    head.corners = write(&mut writer, head.kind, &places, &looks, &faces);
    let mut bytes: Vec<u8> = head.words().iter().flat_map(|w| w.to_le_bytes()).collect();
    bytes.extend(writer.finish());
    bytes
}

/// Numbers that are the same for the same things, in the order in which they come first.
fn unite<T: std::hash::Hash + Eq>(things: impl Iterator<Item = T>) -> Vec<u32> {
    let mut known = HashMap::new();
    things
        .map(|thing| {
            let next = known.len() as u32;
            *known.entry(thing).or_insert(next)
        })
        .collect()
}

/// Writes all faces from neighbour to neighbour, then all corners. Returns how many corners there are now: those that
/// are the same have become one.
fn write(writer: &mut Writer, kind: Kind, places: &[[i32; 3]], looks: &[Look], faces: &[[u32; 3]]) -> u32 {
    let points = unite(places.iter());
    let corners = unite(places.iter().zip(looks));
    // Where a face has an edge in this direction.
    let mut sides: Vec<(u64, u32)> = Vec::with_capacity(3 * faces.len());
    let edge = |a: u32, b: u32| u64::from(a) << 32 | u64::from(b);
    for (f, face) in faces.iter().enumerate() {
        let p = face.map(|c| points[c as usize]);
        sides.extend((0..3).map(|k| (edge(p[k], p[(k + 1) % 3]), f as u32)));
    }
    sides.sort_unstable();

    let mut mesh = Mesh::new(kind, places.len());
    let mut is_done = vec![false; faces.len()];
    // Numbers of points and corners here and there, and for each new corner one of ours.
    let (mut my_point, mut their_point) = (vec![None; points.len()], Vec::new());
    let (mut my_corner, mut order) = (vec![None; corners.len()], Vec::new());
    let mut waiting = 0..faces.len() as u32;
    for _ in 0..faces.len() {
        // The latest open edge that has a neighbour, or else the next face that is left.
        let found = mesh.open_edges().enumerate().find_map(|(at, [a, b])| {
            let key = edge(their_point[a as usize], their_point[b as usize]);
            let from = sides.partition_point(|s| s.0 < key);
            let face = sides[from..].iter().take_while(|s| s.0 == key).find(|s| !is_done[s.1 as usize])?;
            Some((Some(at as u32), key, face.1))
        });
        let Some((at, key, face)) = found.or_else(|| waiting.find(|&f| !is_done[f as usize]).map(|f| (None, 0, f)))
        else {
            break;
        };
        is_done[face as usize] = true;
        let mut own = faces[face as usize];
        if at.is_some() {
            let begins = |k: &usize| edge(points[own[*k] as usize], points[own[(k + 1) % 3] as usize]) == key;
            let first = (0..3).find(begins).unwrap_or(0);
            own.rotate_left(first);
        }
        let their = own.map(|c| points[c as usize]);
        let point = their.map(|p| my_point[p as usize]);
        let corner = std::array::from_fn(|k| {
            let corner = my_corner[corners[own[k] as usize] as usize]?;
            mesh.reaches(at, k, point[k]?, corner).then_some(corner)
        });
        let wanted = Wanted { edge: at, points: point, places: own.map(|c| places[c as usize]), corners: corner };
        let made = mesh.face(writer, &wanted);
        for k in 0..3 {
            let place = mesh.corners[made[k] as usize].point;
            if place as usize == their_point.len() {
                their_point.push(their[k]);
                my_point[their[k] as usize] = Some(place);
            }
            if made[k] as usize == order.len() {
                order.push(own[k]);
                my_corner[corners[own[k] as usize] as usize] = Some(made[k]);
            }
        }
    }
    for &c in &order {
        mesh.look(writer, &looks[c as usize]);
    }
    order.len() as u32
}

/// Reads a mesh, a little at a time, so that a page can do something else in between.
pub struct Reading {
    bytes: Vec<u8>,
    head: Head,
    mesh: Mesh,
    bookmark: Bookmark,
    pub shape: Shape,
}

impl Reading {
    /// Nothing if the bytes are no mesh.
    pub fn new(bytes: Vec<u8>) -> Option<Self> {
        let stream = bytes.get(4 * HEAD..)?;
        let word = |k: usize| u32::from_le_bytes(std::array::from_fn(|i| bytes[4 * k + i]));
        let head = Head::from(std::array::from_fn(word));
        // No corner is there without a face.
        if head.corners > head.faces.checked_mul(3)? {
            return None;
        }
        let bookmark = Reader::new(stream).bookmark();
        let corners = head.corners as usize;
        let room = |has: bool, count: usize| Vec::with_capacity(if has { count } else { 0 });
        let shape = Shape {
            places: Vec::with_capacity(3 * corners),
            normals: room(head.kind.has_normals, 3 * corners),
            uvs: room(head.kind.uv.is_some(), 2 * corners),
            colors: Vec::with_capacity(head.kind.channels * corners),
            faces: Vec::with_capacity(3 * head.faces as usize),
        };
        Some(Self { head, mesh: Mesh::new(head.kind, corners), bookmark, shape, bytes })
    }

    /// Reads so many faces or corners more. Returns whether there are others.
    pub fn step(&mut self, count: usize) -> bool {
        let Self { head, mesh, shape, .. } = self;
        let mut reader = Reader::resume(&self.bytes[4 * HEAD..], self.bookmark);
        let mut left = count;
        while left > 0 && shape.faces.len() < 3 * head.faces as usize {
            shape.faces.extend(mesh.face(&mut reader, &Wanted::default()));
            left -= 1;
        }
        while left > 0 && mesh.looks.len() < mesh.corners.len() {
            let number = mesh.looks.len();
            mesh.look(&mut reader, &Look::default());
            let look = mesh.looks[number];
            let place = mesh.points[mesh.corners[number].point as usize];
            let back = |low: f32, step: f32, v: i32| (f64::from(low) + f64::from(step) * f64::from(v)) as f32;
            shape.places.extend((0..3).map(|k| back(head.low[k], head.step, place[k])));
            if head.kind.has_normals {
                shape.normals.extend(normal_back(look.normal).map(|v| v as f32));
            }
            if head.kind.uv.is_some() {
                shape.uvs.extend((0..2).map(|k| back(head.uv_low[k], head.uv_step[k], look.uv[k])));
            }
            let most = f64::from((1u32 << head.kind.color_bits) - 1);
            shape.colors.extend((0..head.kind.channels).map(|k| (f64::from(look.color[k]) / most) as f32));
            left -= 1;
        }
        self.bookmark = reader.bookmark();
        shape.faces.len() < 3 * head.faces as usize || mesh.looks.len() < mesh.corners.len()
    }
}
