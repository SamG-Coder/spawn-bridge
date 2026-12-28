//! Numbers with as few bits as they are worth: a binary range coder whose chances learn while it runs.
//! Writer and reader have one interface, so that a format is written down only once.

/// Two guesses for a one, a quick and a slow one. Their mean is used.
#[derive(Clone, Copy)]
pub struct Chance {
    quick: u16,
    slow: u16,
}

const QUICK: u32 = 4;
const SLOW: u32 = 7;
const HALF: u16 = 1 << 15;

impl Default for Chance {
    fn default() -> Self {
        Self { quick: HALF, slow: HALF }
    }
}

impl Chance {
    /// Of 2^16, never 0 and never all of it.
    #[inline(always)]
    fn of_one(self) -> u32 {
        ((u32::from(self.quick) + u32::from(self.slow)) >> 1).clamp(32, 65504)
    }

    #[inline(always)]
    fn learn(&mut self, bit: bool) {
        let aim = if bit { 65535i32 } else { 0 };
        let toward = |p: u16, rate| (i32::from(p) + ((aim - i32::from(p)) >> rate)) as u16;
        self.quick = toward(self.quick, QUICK);
        self.slow = toward(self.slow, SLOW);
    }
}

pub trait Coder {
    /// Whether values that are handed in count. A reader ignores them and returns its own.
    const WRITES: bool;
    fn bit(&mut self, chance: &mut Chance, bit: bool) -> bool;
    /// Bits that nothing is known about, at most 16.
    fn raw(&mut self, value: u32, bits: u32) -> u32;
}

/// A carry goes back into bytes that are already there.
pub struct Writer {
    bytes: Vec<u8>,
    low: u64,
    range: u32,
}

impl Default for Writer {
    fn default() -> Self {
        Self { bytes: Vec::new(), low: 0, range: u32::MAX }
    }
}

impl Writer {
    fn settle(&mut self) {
        if self.low >> 32 != 0 {
            for byte in self.bytes.iter_mut().rev() {
                *byte = byte.wrapping_add(1);
                if *byte != 0 {
                    break;
                }
            }
            self.low &= 0xffff_ffff;
        }
        while self.range < 1 << 24 {
            self.bytes.push((self.low >> 24) as u8);
            self.low = (self.low << 8) & 0xffff_ffff;
            self.range <<= 8;
        }
    }

    pub fn finish(mut self) -> Vec<u8> {
        self.bytes.extend_from_slice(&(self.low as u32).to_be_bytes());
        self.bytes
    }
}

impl Coder for Writer {
    const WRITES: bool = true;

    fn bit(&mut self, chance: &mut Chance, bit: bool) -> bool {
        let part = (self.range >> 16) * chance.of_one();
        if bit {
            self.range = part;
        } else {
            self.low += u64::from(part);
            self.range -= part;
        }
        chance.learn(bit);
        self.settle();
        bit
    }

    fn raw(&mut self, value: u32, bits: u32) -> u32 {
        self.range >>= bits;
        self.low += u64::from(value) * u64::from(self.range);
        self.settle();
        value
    }
}

/// Past the end it reads zeros.
pub struct Reader<'a> {
    bytes: &'a [u8],
    at: usize,
    code: u32,
    range: u32,
}

/// What a reader has to remember while its bytes are lent to somebody else.
#[derive(Clone, Copy, Default)]
pub struct Bookmark(usize, u32, u32);

impl<'a> Reader<'a> {
    pub fn new(bytes: &'a [u8]) -> Self {
        let mut reader = Self { bytes, at: 0, code: 0, range: u32::MAX };
        for _ in 0..4 {
            reader.code = reader.code << 8 | reader.next();
        }
        reader
    }

    pub fn resume(bytes: &'a [u8], Bookmark(at, code, range): Bookmark) -> Self {
        Self { bytes, at, code, range }
    }

    pub fn bookmark(&self) -> Bookmark {
        Bookmark(self.at, self.code, self.range)
    }

    #[inline(always)]
    fn next(&mut self) -> u32 {
        let byte = self.bytes.get(self.at).copied().unwrap_or(0);
        self.at += 1;
        u32::from(byte)
    }

    #[inline(always)]
    fn settle(&mut self) {
        while self.range < 1 << 24 {
            self.code = self.code << 8 | self.next();
            self.range <<= 8;
        }
    }
}

impl Coder for Reader<'_> {
    const WRITES: bool = false;

    #[inline(always)]
    fn bit(&mut self, chance: &mut Chance, _: bool) -> bool {
        let part = (self.range >> 16) * chance.of_one();
        let bit = self.code < part;
        if bit {
            self.range = part;
        } else {
            self.code -= part;
            self.range -= part;
        }
        chance.learn(bit);
        self.settle();
        bit
    }

    #[inline(always)]
    fn raw(&mut self, _: u32, bits: u32) -> u32 {
        self.range >>= bits;
        let value = (self.code / self.range).min((1 << bits) - 1);
        self.code -= value * self.range;
        self.settle();
        value
    }
}

/// A choice out of N, which is a power of two.
#[derive(Clone)]
pub struct Choice<const N: usize>([Chance; N]);

impl<const N: usize> Default for Choice<N> {
    fn default() -> Self {
        Self([Chance::default(); N])
    }
}

impl<const N: usize> Choice<N> {
    #[inline(always)]
    pub fn code<C: Coder>(&mut self, coder: &mut C, value: u32) -> u32 {
        let mut node = 1;
        for k in (0..N.trailing_zeros()).rev() {
            let bit = coder.bit(&mut self.0[node & (N - 1)], value >> k & 1 != 0);
            node = node << 1 | usize::from(bit);
        }
        (node - N) as u32
    }
}

/// A whole number, small ones being likely: how long it is, its two bits below the first, and the rest as it is.
#[derive(Clone)]
pub struct Number {
    length: Choice<32>,
    upper: [Choice<4>; 32],
}

/// Longer numbers do not fit.
const LONGEST: u32 = 31;
/// Bits that are written at once.
const PIECE: u32 = 12;

impl Default for Number {
    fn default() -> Self {
        Self { length: Choice::default(), upper: std::array::from_fn(|_| Choice::default()) }
    }
}

impl Number {
    #[inline(always)]
    pub fn count<C: Coder>(&mut self, coder: &mut C, value: u32) -> u32 {
        debug_assert!(value >> LONGEST == 0);
        let length = self.length.code(coder, 32 - value.leading_zeros());
        if length < 2 {
            return length;
        }
        let mut rest = (length - 1).saturating_sub(2);
        let upper = length - 1 - rest;
        let own = value >> rest & ((1 << upper) - 1);
        let mut result = 1 << upper | self.upper[length as usize].code(coder, own);
        while rest > 0 {
            let bits = rest.min(PIECE);
            rest -= bits;
            result = result << bits | coder.raw(value >> rest & ((1 << bits) - 1), bits);
        }
        result
    }

    /// The same with a sign.
    #[inline(always)]
    pub fn code<C: Coder>(&mut self, coder: &mut C, value: i32) -> i32 {
        let folded = self.count(coder, (value << 1 ^ value >> 31) as u32);
        (folded >> 1) as i32 ^ -((folded & 1) as i32)
    }
}

/// About how many bits a difference takes.
pub fn price(value: i32) -> u32 {
    2 * (32 - value.unsigned_abs().leading_zeros())
}
