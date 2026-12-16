# 2.5D video studio (a Claude skill)

Narrated cartoon videos made entirely in code: flat 2D characters on 3D sets, with captions, transitions and sound. No image or video generation models.

## Install

- **Claude Code:** unzip so the folder sits at `~/.claude/skills/animated-short/` (for every project) or `<your project>/.claude/skills/animated-short/` (for one project).
- **Claude apps:** Settings, Capabilities, Skills, upload the zip.

## Use

Open Claude in an empty folder and say "set up my video studio". It asks what your videos are about, renders three art directions for you to choose from (or mix), locks your pick into the folder, and then makes videos in that look whenever you ask.

## Needs

Node.js 20 or newer, ffmpeg, Python 3 with Pillow and numpy, about 1.5 GB of disk for the installed project, and internet on the first run. A voice is needed for narration: a voice service you already use, your own recording, or the computer's built-in voice for drafts. For word timing, one speech-to-text package (the setup check tells you which and how to install it).
