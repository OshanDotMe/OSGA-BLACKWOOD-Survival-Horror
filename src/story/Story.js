export const DOCS = {
  photo: {
    title: 'The photograph',
    text: 'A faded photograph of two boys on a porch. On the back, in your brother\'s handwriting:\n\n"Blackwood, July. Dad says we can\'t stay. I found something in the woods behind the church. Don\'t tell anyone."\n\nHe vanished near this town six years ago.'
  },
  tape: {
    title: 'Damaged audio transcript',
    text: 'Transcript of the recording from the package. Most of it is static.\n\n"... the ninth night. They said the subjects were stable. They were not stable. If anyone finds this, do not go below the hospital. It listens. It is still ... [static] ... Daniel."\n\nThe voice says your name.'
  },
  boothLog: {
    title: 'Gate booth log',
    text: 'Night shift, Oct 14.\n\n22:10 - Three vans, no plates, headed down to the old research annex.\n23:40 - Power flickering town-wide.\n00:30 - Hale house not answering the phone. Key to the Hale place is on the hook here in case the Sheriff asks again.\n02:00 - Every light went out at once. Nobody has come back up the road.'
  },
  journal: {
    title: 'Margaret Hale\'s journal',
    text: 'They told us the sirens were drills. Thomas stopped sleeping after the clinic took his blood. Last night he stood in the yard facing the church, humming something none of us ever taught him.\n\nA boy of about seventeen came asking about the woods behind the church two summers ago. He had a camera. I told him to go home.\n\nThe generator out back still works if you can find a fuse; the clinic took ours. The Sheriff\'s office locks itself when the grid is dead. Don\'t trust the quiet.'
  },
  report: {
    title: 'Sheriff\'s incident report',
    text: 'Oct 15. Evacuation order was never issued.\n\nAnnex access cards revoked at 01:15. Subjects "recovered" from the clinic: 31. Recovered alive: unclear.\n\nInstruction from the state office: bring nothing below ground. Seal the hospital basement. Do not answer the radio after dark.'
  },
  kitchenNote: {
    title: 'Shopping list',
    text: 'Two handwritings on one page.\n\nBread. Milk. Candles. Batteries.\n\nThen, shakier, pressed hard enough to tear the paper:\n\nDO NOT OPEN THE CELLAR. IT KNOWS THE SOUND OF THE LATCH.'
  },
  childDiary: {
    title: 'Mia\'s diary',
    text: 'The nice men at the clinic gave me a sticker. Daddy says the humming is only the pipes.\n\nI can hear it in my teeth now. The thing in the yard waves at me. It has too many elbows.\n\nI waved back. Mummy says never wave back.'
  },
  lectureNotes: {
    title: 'Lecture notes, Dr. E. Voss',
    text: 'PROJECT LAZARUS, phase 4.\n\nConsciousness does not stay where we put it. Subject 12 recited a stranger\'s diary word for word. Subject 19 stopped blinking and began to hum.\n\nThe residents are not to be told. Keep the hospital basement as the primary chamber. Reassure the town.'
  },
  polaroid: {
    title: 'Polaroid',
    text: 'A teenage boy with a camera strap, standing in front of the church. A hospital wristband on his arm. He looks like the younger boy in your photograph, years older.\n\nOn the back, in a neat hand: "Told him to go home. He wouldn\'t. - M.H."'
  },
  radioLog: {
    title: 'Emergency radio log',
    text: 'Oct 15.\n01:20 State office: remain indoors.\n01:45 State office: keep quiet. It follows sound.\n02:10 Static, then someone breathing.\n02:11 A child\'s voice reading out our names, one by one.\n02:30 We have stopped answering.'
  },
  checkpointLog: {
    title: 'Checkpoint 3 log',
    text: 'State Highway Patrol, Oct 14-15.\n\n23:10 Convoy of three vans, no markings, waved through on orders from the capital.\n01:30 Ordered to close the road. No exceptions, no questions.\n02:05 Every light in the valley went out at once.\n02:20 Told to hold position and not look at the town.\n\nNobody has relieved us.'
  },
  receipt: {
    title: 'Fuel receipt',
    text: 'Oct 14, 22:48. Cash. Three vans, no plates.\n\nThe driver asked the way to the old quarry and then to the church. Paid double and told me to keep the change. His hands would not stop shaking.\n\nOn the back, in pencil: "He said they were bringing the rest down tonight."'
  },
  foremanNote: {
    title: 'Foreman\'s note',
    text: 'Closed the mill early.\n\nSaw a line of people in hospital gowns come out of the trees and walk toward the church, barefoot, all in step. Not one of them looked at the road.\n\nLocked the office and hid under the desk until it was light. They did not come back out.'
  },
  churchRegister: {
    title: 'Burial register',
    text: 'Oct 15. Thirty-one names entered in one hand. No dates of death beside any of them.\n\nIn the margin, pressed hard: "They do not stay down. They are not meant to. See Shaft 3, below the quarry road."'
  },
  hunterJournal: {
    title: 'Hunter\'s journal',
    text: 'Third night on the hill.\n\nLights at the quarry again. And something walking between the trees that stands taller than the pines. It stops when I stop. It has no eyes, but it turns toward the sound of my pencil.\n\nI have stopped sleeping facing the door.'
  },
  campNote: {
    title: 'Scout leader\'s notebook',
    text: 'Twelve boys, Oct 14. Fire out by nine.\n\nThey said they heard a boy calling from the water. Not for help. Just calling their names.\n\n(Later, different pen) Tents zipped from the inside. Every torch pointing at the creek.'
  },
  manifest: {
    title: 'Container manifest',
    text: 'Quarry yard, 14 units.\n\nMedical equipment. Restraints. 200 kg cement dust. 40 body bags.\n\nConsignee: PROJECT LAZARUS, Shaft 3.\nDo not inspect. Do not open after dark.'
  },
  bunkerPlaque: {
    title: 'Plaque on the hatch',
    text: 'RESTRICTED\nLAZARUS ACCESS SHAFT 3\nAuthorised personnel only.\n\nScratched underneath, from the other side: "WE ARE STILL HERE".'
  }
};

export const ITEMS = { houseKey: 'Hale house key', fuse: 'Generator fuse' };

export const CHAPTERS = {
  1: { title: 'Chapter 1', sub: 'The Arrival' },
  2: { title: 'Chapter 2', sub: 'The Forgotten Streets' }
};

export class Story {
  constructor() { this.reset(); }
  reset() {
    this.chapter = 1;
    this.flags = { car: false, gate: false, key: false, fuse: false, power: false, lobby: false };
  }
  serialize() { return { chapter: this.chapter, flags: this.flags }; }
  load(d) { if (d) { this.chapter = d.chapter || 1; this.flags = { ...this.flags, ...(d.flags || {}) }; } }

  // The objective list is derived from progress flags, so it can never drift from the game state.
  objectives() {
    const f = this.flags, L = [];
    L.push({ t: 'Search your car', d: f.car });
    if (f.car) L.push({ t: 'Enter Blackwood through the gate', d: f.gate });
    if (f.gate) {
      L.push({ t: 'Find the key to the first house (try the guard booth)', d: f.key });
      if (f.key) L.push({ t: 'Search the first house on the left', d: f.fuse });
      if (f.fuse) L.push({ t: 'Restore power: the generator is beside the house', d: f.power });
      if (f.power) L.push({ t: 'Reach the constable\'s office at the end of the street', d: f.lobby });
      if (f.lobby) L.push({ t: 'Phase 3 ahead: the hospital and the first creature', d: false });
    }
    return L;
  }
}