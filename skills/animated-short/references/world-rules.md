# World rules: what makes a coded cartoon look right

The look (colours, character shapes, fonts) comes from the workspace's `STYLE.md` and `theme/theme.json`. These rules are about something else: the world has to make sense. The cartoon can be silly; the space it happens in obeys ordinary physics. A viewer should never wonder where something came from or why it is in front of something else. Every rule here exists because breaking it was visible in a finished video.

## Space

- **Near covers far.** Whoever is nearer the camera is drawn over whoever is farther, always. Place characters through the engine's cast and actor components; never order them by hand.
- **Furniture hides people.** A person behind a desk, counter, fence, sill or vehicle side is hidden by it up to its top edge. Declare the object as an occluder. A seated person has hips on the seat and legs hidden.
- **Feet on the floor.** Every standing character has both feet on the ground and a contact shadow. People at the same depth are the same size.
- **Openings are holes.** A door, window or tunnel mouth is a real gap with a dark inside or the next space behind it. A door swings on its hinge. Nobody passes through a wall or a closed door.
- **Flat things sit off the wall.** Posters, signs, rugs and floor markings are decals, offset from the surface, so they never flicker against it.
- **No two faces in one plane.** Two solid pieces never share a face. Stop one at the other's surface or offset it; otherwise the join speckles or strobes in the render.
- **The set stays put.** Ground, walls and roofs cover everything the camera sees for the whole move. No piece of set floats, slices across the frame or shows its edge. The camera never passes through an object.

## Things and people

- **Things enter and leave.** Every character and object in a shot was there at the first frame or comes in from a frame edge, a door, a hole or a hand. Nothing appears in the middle of a room. Nothing from the last shot lingers after a cut.
- **Held means held.** A held object sits in the hand and moves with it, every frame, from pick-up to set-down. Ropes are attached at both ends. Water stays at one level.
- **Arms never stretch.** An arm is one fixed length. If the hand cannot reach, move the character or the thing. A reaching hand comes with its sleeve and wrist, never a ball on a line from nowhere.
- **Hands stay off faces.** A gesture, a held prop or a caption never crosses a face, the character's own or anyone else's.
- **Nothing moves in one frame.** A climb, lift, landing or turn takes at least four frames with the in-between poses drawn; a jumper crouches before rising and settles after landing.
- **The picture shows the action.** Each shot shows what its `action` says, visibly: the thing named is in frame and big enough to read, and the verb happens on screen. A crate that is "lifted onto the truck" is seen in the hands, off the ground, travelling, and set down.
- **No filters on characters.** A glow or blur filter around a figure can drop a head or an arm for a frame in a full render. Draw a halo as a wider pale copy underneath instead.

## Camera

- Never still. Every shot pushes in, drifts or tilts for its whole length.
- Low and wide: chest height or lower, field of view around 44 to 52 degrees, a small roll.
- The subject fills the middle of the frame, between 20% and 65% of the height in a vertical video. Characters at 10 to 15% of the frame height are too small to read on a phone: move the camera in.
- The lower third of a vertical frame is caption and app-button space: floor or ground, nothing important.
- Before keying a move, check the set covers the view at the first frame, the last frame and the widest point between.

## Motion and acting

- Anticipate, snap, overshoot, settle. Squash and stretch on every move.
- Ease everything; linear motion only for constant-speed travel.
- Faces act: brows, lids, head tilt, a blink every couple of seconds. A reaction is big enough to see at the size the character is in frame.
- Everything is driven by the frame number. No unseeded randomness, no timers, no CSS animation: a frame must render the same every time.

## Text on screen

- Captions follow the committed caption style exactly: 1 to 3 words at a time, key word highlighted, never over a face or the object the line is about.
- Any other writing in the picture (a sign, a number on a prop) comes from the script's allowed-text list and is spelled exactly as written there.

## Colour roles

Whatever the palette, keep the roles: one outline colour used everywhere, one highlight colour shared by captions and "look here" details, each lead owns one clothing colour nobody else wears, extras are muted, and sets put warm against cool so characters separate from the background.
