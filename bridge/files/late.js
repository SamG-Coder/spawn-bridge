// Loads scripts that are not there from the start.
//
// Spawn's server puts such a script together when somebody first asks for it. Now and then it answers with the error
// 400 instead, mostly right after an update. Then the import fails, and asking once more brings the file but the import
// never ends. Rarely one never ends to begin with. Joining the room anew helps, and by then the server is ready.

/** Seconds before that, so that a server or a line that is down is not asked all the time. */
const PAUSE = 1.5;

/** Seconds after which a script is not expected any more. They are small, so this is enough for slow lines. */
const PATIENCE = 20;

const seconds = (count) => new Promise((tell) => setTimeout(tell, count * 1000));

/** Waits for `load()`, which imports a script. If that does not arrive, the page starts anew and nothing comes back. */
export async function late(load) {
  const tooLong = seconds(PATIENCE).then(() => Promise.reject(new Error("A script of the game did not arrive.")));
  try {
    return await Promise.race([load(), tooLong]);
  } catch (error) {
    console.error(error);
    await seconds(PAUSE);
    room.rejoin();
    return new Promise(() => {});
  }
}
