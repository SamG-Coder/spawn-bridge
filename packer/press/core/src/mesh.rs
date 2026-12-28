//! The faces of a mesh, written from neighbour to neighbour, so that most of a new corner can be guessed from what is
//! there.
//!
//! A *point* is a place. A *corner* is a point with a normal, coordinates and a colour; at creases and seams a point
//! has several. First come all faces with their places. Each begins at an edge of an earlier one, if it can, and its
//! third point is guessed as the fourth of a parallelogram. Then the looks of all corners follow, when the shape is
//! known: a normal is mostly the mean of the faces around it, each counted by its angle there, and coordinates go on
//! from one face to the next as the places do. The same code writes and reads: it is told what is wanted when it
//! writes, and finds it out when it reads. Both sides have to guess the same to the last bit, so only sums, products,
//! quotients and roots are taken.

use crate::coder::{Choice, Coder, Number, price};

const NONE: u32 = u32::MAX;
/// Edges that a face can begin at, counted from the latest, and the symbol for none of them.
const EDGES: usize = 31;
const NO_EDGE: u32 = 31;
/// Edges that are looked through for one that this face closes.
const NEAR_EDGES: usize = 8;
/// Points that were used lately.
const RECENT: usize = 32;

/// How a point is told.
const NEW: u32 = 0;
const CLOSING: u32 = 1;
const LATELY: u32 = 2;
const FAR: u32 = 3;

/// Far points are told by how many others are closer to where the point is looked for, if there are fewer than this.
const NEAREST: usize = 16;

/// How a corner is told: 0 as in the neighbour, 1 to 6 one of the latest at its point, or new.
const NEW_CORNER: u32 = 7;
const OLD_CORNERS: u32 = 6;

/// The largest step along each axis of the box around a mesh, and along both coordinates.
pub const PLACE_MOST: i32 = (1 << 20) - 1;
/// The number of a normal's zero. Its axes go from 0 to twice this.
pub const NORMAL_ZERO: i32 = 8191;
/// Bits of a normal's axis.
pub const NORMAL_BITS: u32 = 14;

/// All of a corner but its place, in whole steps.
#[derive(Clone, Copy, Default, PartialEq, Eq, Hash)]
pub struct Look {
    pub normal: [i32; 2],
    pub uv: [i32; 2],
    pub color: [i32; 4],
}

/// What the reader has to know about a mesh beforehand.
#[derive(Clone, Copy)]
pub struct Kind {
    /// Whether there are normals. One may be off by half of two to the power of `shift`.
    pub has_normals: bool,
    pub shift: u32,
    /// Whether there are coordinates, and how much longer a step of the first is than one of the second.
    pub uv: Option<f64>,
    /// How many numbers a colour has, which may be none, and the bits of each.
    pub channels: usize,
    pub color_bits: u32,
    /// Two to this power is about half as long as an edge, in steps of the places.
    pub cell: u32,
}

#[derive(Clone, Copy)]
struct Edge {
    points: [u32; 2],
    corners: [u32; 2],
    /// The third point and corner of the face that it comes from.
    beyond: [u32; 2],
}

#[derive(Clone, Copy)]
pub struct Corner {
    pub point: u32,
    /// The corner that was made before at the same point.
    older: u32,
    /// The other two corners of the face that it was made for, in turn after it, and the one beyond the edge between
    /// them.
    beside: [u32; 2],
    across: u32,
}

type Vector = [f64; 3];
/// How both coordinates change with the place, on a face.
type Slope = [[f32; 3]; 2];

/// The next face for a writer. Points and corners are their numbers here, or nothing if they are new.
#[derive(Clone, Copy, Default)]
pub struct Wanted {
    pub edge: Option<u32>,
    pub points: [Option<u32>; 3],
    pub places: [[i32; 3]; 3],
    pub corners: [Option<u32>; 3],
}

/// Chances of some kinds of numbers, each by how long the number before it was. They lie on the heap, for they are
/// many.
#[derive(Clone)]
struct Numbers(Vec<Number>);

/// Lengths that are told apart, two of them together.
const LENGTHS: usize = 8;

impl Numbers {
    fn new(kinds: usize) -> Self {
        Self(vec![Number::default(); kinds * LENGTHS])
    }

    #[inline(always)]
    fn after(&mut self, kind: usize, last: i32) -> &mut Number {
        let length = (32 - last.unsigned_abs().leading_zeros()) as usize;
        &mut self.0[kind * LENGTHS + length.div_ceil(2).min(LENGTHS - 1)]
    }
}

struct Chances {
    edge: [Choice<32>; 9],
    point: [[Choice<4>; 16]; 4],
    lately: Choice<32>,
    is_near: Choice<2>,
    near: Number,
    far: Number,
    /// Three axes, of points that nothing is known about and of others.
    place: Numbers,
    corner: [Choice<8>; 18],
    normal_guess: [Choice<4>; 8],
    normal: Numbers,
    uv_guess: [Choice<4>; 12],
    uv: Numbers,
    color_guess: [Choice<2>; 2],
    color: Numbers,
}

impl Default for Chances {
    fn default() -> Self {
        Self {
            edge: Default::default(),
            point: Default::default(),
            lately: Choice::default(),
            is_near: Choice::default(),
            near: Number::default(),
            far: Number::default(),
            place: Numbers::new(2 * 3),
            corner: Default::default(),
            normal_guess: Default::default(),
            normal: Numbers::new(4 * 2),
            uv_guess: Default::default(),
            uv: Numbers::new(12 * 2),
            color_guess: Default::default(),
            color: Numbers::new(2 * 4),
        }
    }
}

/// The points of a mesh by the cells of a grid that they lie in.
struct Cells {
    /// Bits of a cell along each axis.
    bits: u32,
    /// The latest point of all cells that share a place here, and for each point the one before it.
    latest: Vec<u32>,
    before: Vec<u32>,
}

impl Cells {
    /// The list of the latest points is twice as long as there can be points.
    fn new(points: usize, bits: u32) -> Self {
        Self { bits, latest: vec![NONE; (2 * points).next_power_of_two()], before: Vec::with_capacity(points) }
    }

    fn cell(&self, place: [i32; 3]) -> [i32; 3] {
        place.map(|a| a >> self.bits)
    }

    fn index(&self, [x, y, z]: [i32; 3]) -> usize {
        let mixed = (x as u32).wrapping_mul(0x9e37_79b1)
            ^ (y as u32).wrapping_mul(0x85eb_ca77)
            ^ (z as u32).wrapping_mul(0xc2b2_ae3d);
        (mixed ^ mixed >> 15) as usize & (self.latest.len() - 1)
    }

    /// The next point.
    fn add(&mut self, place: [i32; 3]) {
        let at = self.index(self.cell(place));
        self.before.push(self.latest[at]);
        self.latest[at] = self.before.len() as u32 - 1;
    }

    /// Hands over the points in the eight cells that are closest to a place, with their distances from it. Those that
    /// were used lately are left out.
    #[inline(always)]
    fn around(&self, points: &[[i32; 3]], recent: &[u32], place: [i32; 3], mut takes: impl FnMut((i64, u32))) {
        let first = self.cell(place.map(|a| a - (1 << self.bits >> 1)));
        for n in 0..8 {
            let cell = [first[0] + n % 2, first[1] + n / 2 % 2, first[2] + n / 4];
            let mut at = self.latest[self.index(cell)];
            while at != NONE {
                let there = points[at as usize];
                if self.cell(there) == cell && !recent.contains(&at) {
                    let far = (0..3).map(|k| (i64::from(there[k]) - i64::from(place[k])).pow(2)).sum();
                    takes((far, at));
                }
                at = self.before[at as usize];
            }
        }
    }

    /// How many points around a place are closer to it than this one, if it is among them.
    fn rank(&self, points: &[[i32; 3]], recent: &[u32], place: [i32; 3], point: u32) -> Option<u32> {
        let mut all = Vec::new();
        self.around(points, recent, place, |p| all.push(p));
        let own = all.iter().find(|p| p.1 == point)?;
        let rank = all.iter().filter(|p| *p < own).count() as u32;
        (rank < NEAREST as u32).then_some(rank)
    }

    /// The point that has so many closer ones.
    fn at_rank(&self, points: &[[i32; 3]], recent: &[u32], place: [i32; 3], rank: u32) -> Option<u32> {
        let mut nearest = [(i64::MAX, NONE); NEAREST];
        self.around(points, recent, place, |p| {
            if p < nearest[NEAREST - 1] {
                let at = nearest.partition_point(|n| *n < p);
                nearest.copy_within(at..NEAREST - 1, at + 1);
                nearest[at] = p;
            }
        });
        nearest.get(rank as usize).map(|n| n.1).filter(|&p| p != NONE)
    }
}

/// Everything that both sides know about a mesh, and the chances.
pub struct Mesh {
    chances: Box<Chances>,
    kind: Kind,
    pub points: Vec<[i32; 3]>,
    newest: Vec<u32>,
    pub corners: Vec<Corner>,
    edges: Vec<Edge>,
    /// Finds points by their places.
    cells: Cells,
    recent: [u32; RECENT],
    last_edge: usize,
    /// How the last two points were told, and how far the last new one was from its guess.
    last_points: usize,
    last_off: i32,
    /// The normals of the faces around each point and each corner, as long as the angles there.
    around_point: Vec<Vector>,
    around_corner: Vec<Vector>,
    /// What is known of the corners from the first one on.
    pub looks: Vec<Look>,
    slopes: Vec<Option<Slope>>,
    last_slope: Option<Slope>,
    /// How the last look was guessed, normal and coordinates, and how far off that was.
    last_guess: [usize; 2],
    last_far: [i32; 2],
}

impl Mesh {
    /// With memory for so many corners.
    pub fn new(kind: Kind, corners: usize) -> Self {
        Self {
            chances: Box::default(),
            kind,
            points: Vec::with_capacity(corners),
            newest: Vec::with_capacity(corners),
            corners: Vec::with_capacity(corners),
            edges: Vec::with_capacity(4 * EDGES),
            cells: Cells::new(corners, kind.cell),
            recent: [NONE; RECENT],
            last_edge: 0,
            last_points: 0,
            last_off: 0,
            around_point: Vec::with_capacity(corners),
            around_corner: Vec::with_capacity(corners),
            looks: Vec::with_capacity(corners),
            slopes: Vec::with_capacity(corners),
            last_slope: None,
            last_guess: [0; 2],
            last_far: [0; 2],
        }
    }

    /// The edges that the next face can begin at, the likeliest first: its first two points.
    pub fn open_edges(&self) -> impl Iterator<Item = [u32; 2]> + '_ {
        self.edges.iter().rev().take(EDGES).map(|e| e.points)
    }

    /// Writes or reads a face, and returns its corners.
    #[inline(always)]
    pub fn face<C: Coder>(&mut self, coder: &mut C, wanted: &Wanted) -> [u32; 3] {
        let symbol = self.chances.edge[self.last_edge + 3 * (self.last_points & 3).min(2)]
            .code(coder, wanted.edge.unwrap_or(NO_EDGE));
        let edge = (symbol != NO_EDGE && (symbol as usize) < self.edges.len()).then(|| {
            let at = self.edges.len() - 1 - symbol as usize;
            self.edges.remove(at)
        });
        self.last_edge = if edge.is_none() { 2 } else { usize::from(symbol > 0) };
        let mut points = [NONE; 3];
        match &edge {
            Some(e) => {
                points = [e.points[0], e.points[1], NONE];
                let [a, b, c] = [e.points[0], e.points[1], e.beyond[0]].map(|p| self.points[p as usize]);
                let guess = std::array::from_fn(|k| a[k] + b[k] - c[k]);
                points[2] = self.point(coder, 3, wanted, 2, guess, self.closing(e));
            }
            None => {
                let mut guess = self.points.last().copied().unwrap_or_default();
                for k in 0..3 {
                    points[k] = self.point(coder, k, wanted, k, guess, None);
                    guess = self.points[points[k] as usize];
                }
            }
        }
        let corners = self.corners_of(coder, wanted, points, edge.as_ref());
        self.open(points, corners, edge.is_some());
        let angles = angles(points.map(|p| self.points[p as usize]));
        for k in 0..3 {
            add(&mut self.around_point[points[k] as usize], angles[k]);
            add(&mut self.around_corner[corners[k] as usize], angles[k]);
        }
        corners
    }

    /// The third point of a face that fills the gap between this edge and one of the others.
    #[inline(always)]
    fn closing(&self, edge: &Edge) -> Option<u32> {
        let [a, b] = edge.points;
        self.edges.iter().rev().take(NEAR_EDGES).find_map(|e| match e.points {
            [other, end] if end == a => Some(other),
            [start, other] if start == b => Some(other),
            _ => None,
        })
    }

    #[inline(always)]
    fn point<C: Coder>(
        &mut self,
        coder: &mut C,
        case: usize,
        wanted: &Wanted,
        k: usize,
        guess: [i32; 3],
        closing: Option<u32>,
    ) -> u32 {
        let own = wanted.points[k];
        let (mut how, mut lately) = (NEW, 0);
        if let (true, Some(p)) = (C::WRITES, own) {
            how = if closing == own {
                CLOSING
            } else if let Some(at) = self.recent.iter().position(|&r| r == p) {
                lately = at as u32;
                LATELY
            } else {
                FAR
            };
        }
        let how = self.chances.point[case][self.last_points].code(coder, how);
        self.last_points = (self.last_points << 2 | how as usize) & 15;
        let count = self.points.len() as u32;
        let point = match how {
            CLOSING => return closing.unwrap_or(0),
            LATELY => {
                lately = self.chances.lately.code(coder, lately);
                self.recent[lately as usize]
            }
            FAR => {
                // Most of them stand where the next one is looked for, at the rim of another run.
                let rank = own.and_then(|p| self.cells.rank(&self.points, &self.recent, guess, p));
                if self.chances.is_near.code(coder, u32::from(rank.is_some())) == 1 {
                    let rank = self.chances.near.count(coder, rank.unwrap_or(0));
                    self.cells.at_rank(&self.points, &self.recent, guess, rank).unwrap_or(0)
                } else {
                    let back = self.chances.far.count(coder, own.map_or(0, |p| count.wrapping_sub(1 + p)));
                    count.wrapping_sub(1 + back)
                }
            }
            _ => {
                let (mut last, mut far) = (self.last_off, 0);
                let place = std::array::from_fn(|axis| {
                    let own = self.chances.place.after(3 * usize::from(case == 3) + axis, last);
                    last = own.code(coder, wanted.places[k][axis].wrapping_sub(guess[axis]));
                    far = last.saturating_abs().max(far);
                    guess[axis].wrapping_add(last).clamp(0, PLACE_MOST)
                });
                self.last_off = far;
                self.points.push(place);
                self.newest.push(NONE);
                self.cells.add(place);
                self.around_point.push([0.; 3]);
                count
            }
        };
        // Only broken files ask for a point that is not there.
        let point = if point < self.points.len() as u32 { point } else { 0 };
        let until = if how == LATELY { lately as usize } else { RECENT - 1 };
        self.recent.copy_within(0..until, 1);
        self.recent[0] = point;
        point
    }

    /// The corners of a face whose points are known.
    #[inline(always)]
    fn corners_of<C: Coder>(
        &mut self,
        coder: &mut C,
        wanted: &Wanted,
        points: [u32; 3],
        edge: Option<&Edge>,
    ) -> [u32; 3] {
        let mut corners = [NONE; 3];
        let mut is_new = [false; 3];
        let mut before = 0;
        for k in 0..3 {
            let known = edge.filter(|_| k < 2).map(|e| e.corners[k]);
            let newest = self.newest[points[k] as usize];
            let mut which = NEW_CORNER;
            if newest != NONE {
                if let (true, Some(own)) = (C::WRITES, wanted.corners[k]) {
                    which =
                        if known == Some(own) { 0 } else { self.age(newest, own).map_or(NEW_CORNER, |age| age + 1) };
                }
                let case = 9 * usize::from(edge.is_some()) + 3 * k + before;
                which = self.chances.corner[case].code(coder, which);
            }
            before = if which == NEW_CORNER { 1 } else { 2 };
            corners[k] = match which {
                NEW_CORNER => {
                    is_new[k] = true;
                    let number = self.corners.len() as u32;
                    self.corners.push(Corner { point: points[k], older: newest, beside: [NONE; 2], across: NONE });
                    self.around_corner.push([0.; 3]);
                    self.newest[points[k] as usize] = number;
                    number
                }
                0 => known.unwrap_or(newest),
                _ => (1..which).fold(newest, |c, _| match self.corners[c as usize].older {
                    NONE => c,
                    older => older,
                }),
            };
        }
        for k in (0..3).filter(|&k| is_new[k]) {
            let own = &mut self.corners[corners[k] as usize];
            own.beside = [corners[(k + 1) % 3], corners[(k + 2) % 3]];
            // Beyond a seam the picture is another one.
            own.across = edge.filter(|e| k == 2 && e.corners == own.beside).map_or(NONE, |e| e.beyond[1]);
        }
        corners
    }

    /// How many corners were made at the same point after this one, if it can be told.
    fn age(&self, newest: u32, corner: u32) -> Option<u32> {
        let mut at = newest;
        for age in 0..OLD_CORNERS {
            if at == corner {
                return Some(age);
            }
            at = self.corners[at as usize].older;
            if at == NONE {
                break;
            }
        }
        None
    }

    /// Whether a corner can be told without writing it anew.
    pub fn reaches(&self, edge: Option<u32>, k: usize, point: u32, corner: u32) -> bool {
        let known = edge.filter(|_| k < 2).map(|e| self.edges[self.edges.len() - 1 - e as usize].corners[k]);
        known == Some(corner) || self.age(self.newest[point as usize], corner).is_some()
    }

    /// Writes or reads the look of the next corner, once all faces are there.
    #[inline(always)]
    pub fn look<C: Coder>(&mut self, coder: &mut C, wanted: &Look) {
        let number = self.looks.len();
        let own = self.corners[number];
        let last = self.looks.last().copied().unwrap_or_default();
        let known = |c: u32| self.looks.get(c as usize).copied();
        let older = known(own.older);
        // A corner of its face that is known, if there is one.
        let near = own.beside.into_iter().find(|&c| known(c).is_some());
        let beside = near.and_then(known);
        let mut look = Look::default();
        if self.kind.has_normals {
            look.normal = self.normal(coder, wanted, number, older, beside.unwrap_or(last));
        }
        if let Some(aspect) = self.kind.uv {
            look.uv = self.coordinates(coder, wanted, number, older.unwrap_or(last), near, aspect);
        }
        if self.kind.channels > 0 {
            let guesses = [beside.unwrap_or(last).color, older.unwrap_or(last).color];
            look.color = self.color(coder, wanted, guesses, near.is_some());
        }
        self.looks.push(look);
        self.slopes.push(None);
        if self.kind.uv.is_some() {
            self.slopes_of([number as u32, own.beside[0], own.beside[1]]);
        }
    }

    #[inline(always)]
    fn normal<C: Coder>(
        &mut self,
        coder: &mut C,
        wanted: &Look,
        number: usize,
        older: Option<Look>,
        beside: Look,
    ) -> [i32; 2] {
        let own = self.corners[number];
        let guess = |which| match which {
            0 => normal(self.around_corner[number]),
            1 => normal(self.around_point[own.point as usize]),
            2 => older.unwrap_or(beside).normal,
            _ => beside.normal,
        };
        let shift = self.kind.shift;
        let chance = &mut self.chances.normal_guess[self.last_guess[0] + 4 * usize::from(older.is_some())];
        let (which, guess) = choose(coder, chance, guess, wanted.normal, shift);
        self.last_guess[0] = which;
        differ(coder, (&mut self.chances.normal, which), guess, wanted.normal, shift, &mut self.last_far[0])
            .map(|a| a.clamp(0, 2 * NORMAL_ZERO))
    }

    #[inline(always)]
    fn coordinates<C: Coder>(
        &mut self,
        coder: &mut C,
        wanted: &Look,
        number: usize,
        older: Look,
        near: Option<u32>,
        aspect: f64,
    ) -> [i32; 2] {
        let own = self.corners[number];
        let place = |c: u32| self.points[self.corners[c as usize].point as usize];
        let uv = |c: u32| self.looks[c as usize].uv;
        let known = |c: u32| (c as usize) < number;
        let here = self.points[own.point as usize];
        let from = |c: u32, slope: Option<Slope>| slope.map_or(uv(c), |s| along(&s, uv(c), place(c), here));
        let [a, b] = own.beside;
        let has_both = known(a) && known(b);
        let goes_on = || {
            let (places, uvs) = ([place(a), place(b), place(own.across)], [uv(a), uv(b), uv(own.across)]);
            slope(places, uvs).map(|s| unfolded(&s, [places[0], places[1], here, places[2]], uvs[0], uvs[1]))
        };
        let last = (number as u32).checked_sub(1);
        let guess = |which| match (near, which) {
            (Some(_), 0) if has_both => {
                known(own.across).then(goes_on).flatten().unwrap_or_else(|| from(a, self.slopes[a as usize]))
            }
            (Some(_), 1 | 2) if has_both => alike([place(a), place(b), here], uv(a), uv(b), aspect, which == 1),
            (Some(c), 0) => from(c, self.slopes[c as usize]),
            (Some(c), 1) => from(c, self.last_slope),
            (Some(c), 2) => uv(c),
            (None, 0) => last.map_or([0; 2], |c| from(c, self.last_slope)),
            (None, 1) => last.map_or([0; 2], uv),
            (Some(_), _) | (None, 2) => older.uv,
            _ => [0; 2],
        };
        let form = if near.is_none() { 2 } else { usize::from(!has_both) };
        let (which, guess) =
            choose(coder, &mut self.chances.uv_guess[4 * form + self.last_guess[1]], guess, wanted.uv, 0);
        self.last_guess[1] = which;
        differ(coder, (&mut self.chances.uv, 4 * form + which), guess, wanted.uv, 0, &mut self.last_far[1])
            .map(|a| a.clamp(0, PLACE_MOST))
    }

    #[inline(always)]
    fn color<C: Coder>(&mut self, coder: &mut C, wanted: &Look, guesses: [[i32; 4]; 2], has_near: bool) -> [i32; 4] {
        let channels = self.kind.channels;
        let mut which = 0;
        if C::WRITES {
            let cost = |g: &[i32; 4]| (0..channels).map(|i| price(wanted.color[i] - g[i])).sum::<u32>();
            which = u32::from(cost(&guesses[1]) < cost(&guesses[0]));
        }
        let case = usize::from(has_near);
        let before = guesses[self.chances.color_guess[case].code(coder, which) as usize];
        let mut result = before;
        let mut last = 0;
        for i in 0..channels {
            // A colour mostly becomes lighter or darker as a whole. How much shines through has nothing to do with it.
            if (1..3).contains(&i) && before[0] > 0 {
                result[i] = before[i].wrapping_mul(result[0]).wrapping_add(before[0] / 2).wrapping_div(before[0]);
            }
            let off = wanted.color[i].wrapping_sub(result[i]);
            last = self.chances.color.after(4 * case + i, last).code(coder, off);
            result[i] = result[i].wrapping_add(last).clamp(0, (1 << self.kind.color_bits) - 1);
        }
        result
    }

    /// Remembers how the coordinates change on a face, if all of it is known now.
    #[inline(always)]
    fn slopes_of(&mut self, corners: [u32; 3]) {
        let looks = corners.map(|c| self.looks.get(c as usize).map(|l| l.uv));
        let [Some(a), Some(b), Some(c)] = looks else { return };
        let Some(new) = slope(corners.map(|c| self.points[self.corners[c as usize].point as usize]), [a, b, c]) else {
            return;
        };
        self.last_slope = Some(new);
        for c in corners {
            self.slopes[c as usize].get_or_insert(new);
        }
    }

    /// Later faces can begin at the edges of this one, but not where one has begun already.
    #[inline(always)]
    fn open(&mut self, p: [u32; 3], c: [u32; 3], has_edge: bool) {
        for k in usize::from(has_edge)..3 {
            let (a, b, beyond) = (k, (k + 1) % 3, (k + 2) % 3);
            let from = self.edges.len().saturating_sub(NEAR_EDGES + 2);
            if let Some(at) = self.edges[from..].iter().position(|e| e.points == [p[a], p[b]]) {
                self.edges.remove(from + at);
                continue;
            }
            if self.edges.len() == 4 * EDGES {
                self.edges.drain(..2 * EDGES);
            }
            self.edges.push(Edge { points: [p[b], p[a]], corners: [c[b], c[a]], beyond: [p[beyond], c[beyond]] });
        }
    }
}

/// Which of four guesses is the best, and that guess. A reader only works out the one that it needs.
#[inline(always)]
fn choose<C: Coder>(
    coder: &mut C,
    chance: &mut Choice<4>,
    guess: impl Fn(usize) -> [i32; 2],
    wanted: [i32; 2],
    shift: u32,
) -> (usize, [i32; 2]) {
    let mut best = 0;
    if C::WRITES {
        let cost = |g: [i32; 2]| (0..2).map(|i| price(rounded(wanted[i].wrapping_sub(g[i]), shift))).sum::<u32>();
        best = (0..4).min_by_key(|&which| cost(guess(which))).unwrap_or(0) as u32;
    }
    let which = chance.code(coder, best) as usize;
    (which, guess(which))
}

/// A difference in steps that are two to this power long.
#[inline(always)]
fn rounded(off: i32, shift: u32) -> i32 {
    off.wrapping_add(1 << shift >> 1) >> shift
}

/// How far the truth is from a guess. Returns the truth as the reader has it.
#[inline(always)]
fn differ<C: Coder>(
    coder: &mut C,
    (chances, kind): (&mut Numbers, usize),
    guess: [i32; 2],
    wanted: [i32; 2],
    shift: u32,
    last: &mut i32,
) -> [i32; 2] {
    let mut far = 0;
    let result = std::array::from_fn(|i| {
        let off = chances.after(2 * kind + i, *last).code(coder, rounded(wanted[i].wrapping_sub(guess[i]), shift));
        *last = off;
        far = off.saturating_abs().max(far);
        guess[i].wrapping_add(off.wrapping_shl(shift))
    });
    *last = far;
    result
}

fn minus(a: [i32; 3], b: [i32; 3]) -> Vector {
    std::array::from_fn(|i| f64::from(a[i].wrapping_sub(b[i])))
}

fn dot(a: Vector, b: Vector) -> f64 {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}

fn add(sum: &mut Vector, part: Vector) {
    (0..3).for_each(|i| sum[i] += part[i]);
}

fn nearest(a: f64) -> i32 {
    (a + 0.5).floor() as i32
}

/// The normal of a face as long as its angle at each corner.
#[inline(always)]
fn angles([a, b, c]: [[i32; 3]; 3]) -> [Vector; 3] {
    let sides = [minus(b, a), minus(c, b), minus(a, c)];
    let [u, v, _] = sides;
    let cross = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    let long = dot(cross, cross).sqrt();
    if long == 0. {
        return [[0.; 3]; 3];
    }
    let lengths = sides.map(|v| dot(v, v).sqrt());
    std::array::from_fn(|k| {
        let before = (k + 2) % 3;
        let angle = arc(-dot(sides[k], sides[before]) / (lengths[k] * lengths[before]));
        cross.map(|x| x / long * angle)
    })
}

/// The angle that has this cosine, to about 0.004 degrees.
#[inline(always)]
fn arc(cosine: f64) -> f64 {
    let x = cosine.abs().min(1.);
    let angle = (((-0.018_729_3 * x + 0.074_261) * x - 0.212_114_4) * x + 1.570_728_8) * (1. - x).sqrt();
    if cosine < 0. { std::f64::consts::PI - angle } else { angle }
}

/// How the coordinates change on a face, if it has an area.
#[inline(always)]
fn slope(places: [[i32; 3]; 3], uv: [[i32; 2]; 3]) -> Option<Slope> {
    let [u, v] = [1, 2].map(|k| minus(places[k], places[0]));
    let (uu, uv_, vv) = (dot(u, u), dot(u, v), dot(v, v));
    let whole = uu * vv - uv_ * uv_;
    if whole <= 1e-9 * uu * vv {
        return None;
    }
    Some(std::array::from_fn(|i| {
        let [a, b] = [1, 2].map(|k| f64::from(uv[k][i].wrapping_sub(uv[0][i])));
        let (s, t) = ((a * vv - b * uv_) / whole, (b * uu - a * uv_) / whole);
        std::array::from_fn(|axis| (s * u[axis] + t * v[axis]) as f32)
    }))
}

/// Coordinates at a place if they go on from another one as they do on a face there.
#[inline(always)]
fn along(slope: &Slope, uv: [i32; 2], from: [i32; 3], to: [i32; 3]) -> [i32; 2] {
    let way = minus(to, from);
    std::array::from_fn(|i| uv[i].wrapping_add(nearest(dot(slope[i].map(f64::from), way))))
}

/// The coordinates of c if the face beyond the edge from a to b, whose slope this is, goes on in a plane.
#[inline(always)]
fn unfolded(slope: &Slope, [a, b, c, beyond]: [[i32; 3]; 4], ua: [i32; 2], ub: [i32; 2]) -> [i32; 2] {
    let edge = minus(b, a);
    let long = dot(edge, edge);
    let away = |p| {
        let v = minus(p, a);
        let share = dot(edge, v) / long;
        (share, std::array::from_fn(|i| v[i] - share * edge[i]))
    };
    let ((share, own), (_, there)) = (away(c), away(beyond));
    let ratio = (dot(own, own) / dot(there, there)).sqrt();
    if !ratio.is_finite() {
        return ub;
    }
    std::array::from_fn(|i| {
        let on_edge = share * f64::from(ub[i].wrapping_sub(ua[i]));
        ua[i].wrapping_add(nearest(on_edge - ratio * dot(slope[i].map(f64::from), there)))
    })
}

/// Where the third corner lies in the picture if that is not stretched, to the left or to the right of the edge between
/// the first two.
#[inline(always)]
fn alike([a, b, c]: [[i32; 3]; 3], ua: [i32; 2], ub: [i32; 2], aspect: f64, left: bool) -> [i32; 2] {
    let [edge, side] = [b, c].map(|p| minus(p, a));
    let long = dot(edge, edge);
    if long == 0. {
        return ub;
    }
    let along = dot(edge, side) / long;
    let away = (dot(side, side) / long - along * along).max(0.).sqrt();
    let away = if left { away } else { -away };
    let (u, v) = (f64::from(ub[0].wrapping_sub(ua[0])) * aspect, f64::from(ub[1].wrapping_sub(ua[1])));
    [ua[0].wrapping_add(nearest((along * u - away * v) / aspect)), ua[1].wrapping_add(nearest(along * v + away * u))]
}

/// A normal in steps, laid out on an octahedron, from any vector.
#[inline(always)]
pub fn normal(v: Vector) -> [i32; 2] {
    let sum = v[0].abs() + v[1].abs() + v[2].abs();
    if sum == 0. || !sum.is_finite() {
        return [NORMAL_ZERO; 2];
    }
    let (x, y) = (v[0] / sum, v[1] / sum);
    let (x, y) = if v[2] < 0. { ((1. - y.abs()) * side(x), (1. - x.abs()) * side(y)) } else { (x, y) };
    [x, y].map(|a| nearest(a * f64::from(NORMAL_ZERO)) + NORMAL_ZERO)
}

fn side(a: f64) -> f64 {
    if a < 0. { -1. } else { 1. }
}

/// The vector of length one.
pub fn normal_back(n: [i32; 2]) -> Vector {
    let [x, y] = n.map(|a| f64::from(a - NORMAL_ZERO) / f64::from(NORMAL_ZERO));
    let z = 1. - x.abs() - y.abs();
    let (x, y) = if z < 0. { ((1. - y.abs()) * side(x), (1. - x.abs()) * side(y)) } else { (x, y) };
    let length = (x * x + y * y + z * z).sqrt();
    [x / length, y / length, z / length]
}
