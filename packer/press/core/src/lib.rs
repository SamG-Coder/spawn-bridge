//! Presses meshes and pictures, and reads them again. The packer uses it in Node.js to write, and a game in the browser
//! to read. `bridge/files/press/works.js` is the only file that talks to it.
//!
//! Whoever calls puts numbers into memory from `room` and says how many there are. Everything here takes that memory
//! over.

mod blocks;
mod coder;
mod mesh;
mod picture;
mod shape;

use picture::{Picture, Use, unpress};
use shape::{Reading, Shape, Steps};

/// What a work gives. All of them are lists of bytes or of words.
#[derive(Default)]
pub struct Given {
    bytes: Vec<u8>,
    shape: Shape,
}

/// Memory for so many words of four bytes.
#[unsafe(no_mangle)]
pub extern "C" fn room(words: usize) -> *mut u32 {
    let mut room = std::mem::ManuallyDrop::new(vec![0u32; words].into_boxed_slice());
    room.as_mut_ptr()
}

/// Takes back what `room` has given, as numbers of another kind.
///
/// # Safety
/// `at` comes from `room` with the same number of words, and nobody uses it any more.
unsafe fn taken<T: Copy>(at: *mut u32, words: usize, make: fn(u32) -> T) -> Vec<T> {
    if words == 0 {
        return Vec::new();
    }
    let all = unsafe { Box::from_raw(std::ptr::slice_from_raw_parts_mut(at, words)) };
    all.iter().map(|&word| make(word)).collect()
}

unsafe fn bytes_from(at: *mut u32, length: usize) -> Vec<u8> {
    let words = unsafe { taken(at, length.div_ceil(4), |word| word) };
    let mut bytes: Vec<u8> = words.iter().flat_map(|word| word.to_le_bytes()).collect();
    bytes.truncate(length);
    bytes
}

/// Presses a mesh. Lists that it does not have are empty, and `channels` is how many numbers a colour has.
///
/// # Safety
/// All lists come from `room`. Those of corners have 3, 3, 2 and `channels` words for each, and that of faces 3.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn press_mesh(
    places: *mut u32,
    normals: *mut u32,
    uvs: *mut u32,
    colors: *mut u32,
    faces: *mut u32,
    corners: usize,
    has_normals: usize,
    has_uvs: usize,
    channels: usize,
    triangles: usize,
    place_step: f64,
    normal_bits: u32,
    uv_step: f64,
    color_bits: u32,
) -> *mut Given {
    let float = f32::from_bits;
    let shape = unsafe {
        Shape {
            places: taken(places, 3 * corners, float),
            normals: taken(normals, 3 * corners * has_normals, float),
            uvs: taken(uvs, 2 * corners * has_uvs, float),
            colors: taken(colors, channels * corners, float),
            faces: taken(faces, 3 * triangles, |word| word),
        }
    };
    let steps = Steps { place: place_step, normal: normal_bits, uv: uv_step, color: color_bits };
    let bytes = shape::press(&shape, channels, &steps);
    Box::into_raw(Box::new(Given { bytes, ..Given::default() }))
}

/// Begins to read a pressed mesh. Gives nothing if it is none.
///
/// # Safety
/// `at` comes from `room` with enough words for so many bytes.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn mesh_begin(at: *mut u32, length: usize) -> *mut Reading {
    let bytes = unsafe { bytes_from(at, length) };
    Reading::new(bytes).map_or(std::ptr::null_mut(), |reading| Box::into_raw(Box::new(reading)))
}

/// Reads so many faces or corners more. Returns whether there are others.
///
/// # Safety
/// `reading` comes from `mesh_begin`.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn mesh_step(reading: *mut Reading, count: usize) -> bool {
    unsafe { &mut *reading }.step(count)
}

/// # Safety
/// `reading` comes from `mesh_begin`, and nobody uses it any more.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn mesh_end(reading: *mut Reading) -> *mut Given {
    let reading = unsafe { Box::from_raw(reading) };
    Box::into_raw(Box::new(Given { shape: reading.shape, ..Given::default() }))
}

/// Begins to press a picture with four bytes for each texel. `kind` is its number in `Use`.
///
/// # Safety
/// `at` comes from `room` with a word for each texel.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn picture_begin(at: *mut u32, width: usize, height: usize, kind: u32) -> *mut Picture {
    let texels = unsafe { bytes_from(at, 4 * width * height) };
    Box::into_raw(Box::new(Picture::new(width, height, Use::from(kind), &texels)))
}

/// Presses so many rows of blocks more. Returns whether there are others.
///
/// # Safety
/// `picture` comes from `picture_begin`.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn picture_step(picture: *mut Picture, rows: usize) -> bool {
    unsafe { &mut *picture }.step(rows)
}

/// # Safety
/// `picture` comes from `picture_begin`, and nobody uses it any more.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn picture_end(picture: *mut Picture) -> *mut Given {
    let picture = unsafe { Box::from_raw(picture) };
    Box::into_raw(Box::new(Given { bytes: picture.blocks, ..Given::default() }))
}

/// Turns blocks of a picture, or of some rows of it, into texels with four bytes each.
///
/// # Safety
/// `at` comes from `room` with enough words for so many bytes.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn texels(at: *mut u32, length: usize, width: usize, height: usize, kind: u32) -> *mut Given {
    let blocks = unsafe { bytes_from(at, length) };
    let mut result = Given::default();
    unpress(&blocks, Use::from(kind), width, height, &mut result.bytes);
    Box::into_raw(Box::new(result))
}

/// Where a list of a result lies: bytes, places, normals, coordinates, colours and faces.
///
/// # Safety
/// `result` comes from here.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn list(result: *const Given, which: u32) -> *const u8 {
    let Given { bytes, shape } = unsafe { &*result };
    match which {
        0 => bytes.as_ptr(),
        1 => shape.places.as_ptr().cast(),
        2 => shape.normals.as_ptr().cast(),
        3 => shape.uvs.as_ptr().cast(),
        4 => shape.colors.as_ptr().cast(),
        _ => shape.faces.as_ptr().cast(),
    }
}

/// How long it is.
///
/// # Safety
/// `result` comes from here.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn length(result: *const Given, which: u32) -> usize {
    let Given { bytes, shape } = unsafe { &*result };
    match which {
        0 => bytes.len(),
        1 => shape.places.len(),
        2 => shape.normals.len(),
        3 => shape.uvs.len(),
        4 => shape.colors.len(),
        _ => shape.faces.len(),
    }
}

/// # Safety
/// `result` comes from here, and nobody uses it any more.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn forget(result: *mut Given) {
    drop(unsafe { Box::from_raw(result) });
}
