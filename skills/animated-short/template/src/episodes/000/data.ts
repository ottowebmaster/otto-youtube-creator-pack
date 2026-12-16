// GENERATED from episodes/000-example/shots.json by scripts/gen-shot-data.py. Do not edit by hand.
import {EpisodeMeta, ShotData, shotHelpers} from '../../engine';

export const SHOTS: ShotData[] = [
 {
  "id": 1,
  "set": "ROOM",
  "line": "She folds a paper plane and throws it with all her might.",
  "camera": "low wide past the bin to the desk, slow push in",
  "action": "LEAD stands left of the desk holding a paper plane, winds up and throws it up and out of frame. FRIEND watches from behind the desk.",
  "transition": "none",
  "startFrame": 0,
  "durationInFrames": 84,
  "words": [
   [
    "She",
    0.1,
    0.25
   ],
   [
    "folds",
    0.25,
    0.55
   ],
   [
    "a",
    0.55,
    0.62
   ],
   [
    "paper",
    0.62,
    0.9
   ],
   [
    "plane",
    0.9,
    1.3
   ],
   [
    "and",
    1.4,
    1.5
   ],
   [
    "throws",
    1.5,
    1.85
   ],
   [
    "it",
    1.85,
    1.95
   ],
   [
    "with",
    1.95,
    2.1
   ],
   [
    "all",
    2.1,
    2.25
   ],
   [
    "her",
    2.25,
    2.35
   ],
   [
    "might.",
    2.35,
    2.75
   ]
  ]
 },
 {
  "id": 2,
  "set": "ROOM",
  "line": "It nosedives straight into the bin.",
  "camera": "closer on LEAD and the bin, slow drift",
  "action": "The plane drops in from the top and dives into the bin beside LEAD; she flinches.",
  "transition": "push left",
  "startFrame": 84,
  "durationInFrames": 48,
  "words": [
   [
    "It",
    0.05,
    0.15
   ],
   [
    "nosedives",
    0.15,
    0.7
   ],
   [
    "straight",
    0.7,
    1.0
   ],
   [
    "into",
    1.0,
    1.15
   ],
   [
    "the",
    1.15,
    1.22
   ],
   [
    "bin.",
    1.22,
    1.5
   ]
  ]
 },
 {
  "id": 3,
  "set": "ROOM",
  "line": "So she fishes it out",
  "camera": "low on the bin, slow push",
  "action": "LEAD leans over and reaches into the bin; her hand goes in behind the rim and comes out with the plane.",
  "transition": "cut",
  "startFrame": 132,
  "durationInFrames": 42,
  "words": [
   [
    "So",
    0.05,
    0.2
   ],
   [
    "she",
    0.2,
    0.35
   ],
   [
    "fishes",
    0.35,
    0.75
   ],
   [
    "it",
    0.75,
    0.85
   ],
   [
    "out",
    0.85,
    1.25
   ]
  ]
 },
 {
  "id": 4,
  "set": "OUTDOOR",
  "line": "and tries again outside,",
  "camera": "low wide by the fence, drift right",
  "action": "LEAD walks in from the left holding the plane and stops, determined.",
  "transition": "whip right",
  "startFrame": 174,
  "durationInFrames": 45,
  "words": [
   [
    "and",
    0.05,
    0.15
   ],
   [
    "tries",
    0.15,
    0.45
   ],
   [
    "again",
    0.45,
    0.8
   ],
   [
    "outside,",
    0.8,
    1.35
   ]
  ]
 },
 {
  "id": 5,
  "set": "OUTDOOR",
  "line": "where the wind carries it away.",
  "camera": "low, slow push and tilt up after the plane",
  "action": "LEAD throws; the wind lifts the plane up and away out of the top of frame; she cheers.",
  "transition": "cut",
  "startFrame": 219,
  "durationInFrames": 60,
  "words": [
   [
    "where",
    0.05,
    0.2
   ],
   [
    "the",
    0.2,
    0.28
   ],
   [
    "wind",
    0.28,
    0.65
   ],
   [
    "carries",
    0.65,
    1.05
   ],
   [
    "it",
    1.05,
    1.15
   ],
   [
    "away.",
    1.15,
    1.7
   ]
  ]
 }
] as ShotData[];

export const EPISODE: EpisodeMeta = {
 "episode": "000-example",
 "title": "The paper plane that would not fly",
 "cast": {
  "LEAD": {
   "name": "Lead",
   "outfit": {
    "top": {
     "style": "shirt",
     "color": "hero1"
    },
    "hair": {
     "style": "bun",
     "color": "#4a2f22"
    }
   },
   "holds": "paperplane",
   "note": "folds the plane; owns hero1"
  },
  "FRIEND": {
   "name": "Friend",
   "outfit": {
    "top": {
     "style": "stripes",
     "color": "rival1",
     "accent": "paper"
    },
    "hat": {
     "style": "ballcap",
     "color": "rival2"
    }
   },
   "note": "watches from behind the desk; owns rival1"
  }
 },
 "sets": {
  "ROOM": {
   "set": "room",
   "props": [
    "desk",
    {
     "kind": "poster",
     "label": "FLY!",
     "x": 0.15
    },
    {
     "kind": "window",
     "x": 0.95
    },
    {
     "kind": "shelf",
     "x": 1.25
    },
    {
     "kind": "lamp",
     "x": -1.75
    },
    "rug",
    "clock",
    {
     "kind": "bin",
     "x": -0.45,
     "z": -0.4
    }
   ],
   "note": "LEAD's room: the bin stands in front of the desk, at her right"
  },
  "OUTDOOR": {
   "set": "outdoor",
   "props": [
    {
     "kind": "fence",
     "x": 0.2,
     "z": -1.7
    },
    "tree",
    "bush",
    "tree",
    "rock",
    "cloud",
    "cloud",
    "bush",
    "tree"
   ],
   "note": "a field with a fence"
  }
 },
 "paletteRoles": {
  "hero1": "LEAD",
  "rival1": "FRIEND",
  "paper": "the paper plane"
 },
 "screenText": [
  "FLY!"
 ],
 "vo": null
} as unknown as EpisodeMeta;

export const {shot, wordFrame, caps} = shotHelpers(SHOTS);
