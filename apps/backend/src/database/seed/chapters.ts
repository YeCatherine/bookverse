/**
 * Sample chapters for the three BookVerse concept titles. Written for this
 * project: original text, not taken from any published work. Paragraphs
 * are separated by a blank line.
 */
export interface SeedChapter {
  title: string;
  body: string;
}

export const seedChapters: Record<string, SeedChapter[]> = {
  'The Quiet Grove': [
    {
      title: 'Arrival',
      body: [
        'The bus left Nell at the end of the gravel road and went on without her, its brake lights shrinking until the hedges closed over them. She stood with one bag and a key that had arrived in an envelope with no letter, only her grandmother’s handwriting on the label: for when you are ready.',
        'She had not been ready. She had come anyway.',
        'The grove began where the road gave up. Forty pear trees in uneven rows, older than the house, older than anyone who remembered planting them. In the late light their trunks were the colour of strong tea, and the ground beneath them was soft with the leaves of a year nobody had raked.',
      ].join('\n\n'),
    },
    {
      title: 'The Pear Ledger',
      body: [
        'In the kitchen drawer, under string and spent matches, Nell found the ledger. Each page was a year. Each line was a tree, numbered, and beside each number a few words in pencil: heavy crop, split bark, the wren nested here again.',
        'The last entry was dated two springs ago. Tree nineteen: still waiting.',
        'She walked the rows that evening with the ledger open, counting, until she stood in front of a thin tree near the wall that had never, as far as the pages said, produced a single pear. Its branches were full of small, hard buds.',
      ].join('\n\n'),
    },
    {
      title: 'Frost Before Morning',
      body: [
        'The radio promised frost. Nell had read enough of the ledger to know what that meant in April, and enough of her grandmother to know what she would have done.',
        'She carried every blanket in the house into the grove and draped them over the lowest branches of tree nineteen, then sat with her back against its trunk and a lantern at her feet, listening to the cold arrive in small cracks and settlings.',
        'When the sky paled she lifted one corner of the wool. The buds were whole. She did not write anything in the ledger yet. Some things, she thought, you wait to be sure of.',
      ].join('\n\n'),
    },
  ],
  'The Cedar Letters': [
    {
      title: 'The Chest',
      body: [
        'The cedar chest came with the flat, the way some flats come with a draught or a neighbour who practises the cello. The agent called it a feature. Tove called it a problem, until she tried to move it and found it full.',
        'Letters, bundled in string and sorted by year. None of them had been opened.',
        'Every envelope was addressed in the same careful hand to the same name, Mira Sand, at this address, and every one had been returned unread, the post office stamp sitting over the address like a closed door.',
      ].join('\n\n'),
    },
    {
      title: 'Return to Sender',
      body: [
        'Tove did not open them. She told herself this was principle, and partly it was. Mostly she was afraid that whatever was inside would be smaller than the shape it made in the room.',
        'Instead she read the outsides. The stamps changed with the decades: a king, a queen, a run of birds. The postmarks moved along the coast, town by town, as if the writer had been walking north and posting a letter at every harbour.',
        'The last one was postmarked from a village forty minutes away by train. It was dated the spring before she moved in.',
      ].join('\n\n'),
    },
    {
      title: 'Forty Minutes North',
      body: [
        'The village had one street, one shop and one bench facing the water. An old man sat on the bench with a notebook on his knee, writing slowly, as if each word needed to be checked before it was allowed out.',
        'Tove sat at the other end and held up the bundle. He looked at it for a long time.',
        '“She moved,” he said at last. “I always knew she had. It was easier to keep writing to the house.” He closed the notebook. “Would you like to hear what they say? I remember all of them.”',
      ].join('\n\n'),
    },
  ],
  'A Map of Small Kindnesses': [
    {
      title: 'Counter Two',
      body: [
        'Ada worked counter two at the town post office, which meant she saw everybody eventually: the tax letters, the birthday parcels, the boxes sent back because they did not fit.',
        'She began the map by accident. A man paid for a stranger’s stamps when the stranger’s card was declined, and Ada, without quite deciding to, marked the street on the back of a delivery chart with a small pencil star.',
        'By the end of the month there were nine stars. By the end of the year there were so many she bought a proper map and pinned it inside the cupboard where the spare tape was kept.',
      ].join('\n\n'),
    },
    {
      title: 'Where the Stars Cluster',
      body: [
        'The stars were not spread evenly. They gathered along the bus route, around the laundrette, and in a tight knot near the school gate at half past three.',
        'There were empty places too. The new estate on the hill had none at all. Ada did not think the people there were unkind. She thought, more likely, that nobody had yet given them a reason to stand still near each other.',
        'She started to wonder what a reason might look like, and whether a post office could be one.',
      ].join('\n\n'),
    },
    {
      title: 'The Blank Postcards',
      body: [
        'In March, Ada left a stack of blank postcards on the counter with a sign: write to someone on the hill. Postage paid. She paid for it out of her own wages, one card at a time.',
        'The first week, three were taken. The second week, eleven. A girl from the school wrote to every house on one side of a single road, and a week later a woman from that road came in to ask who had sent it, because she wanted to write back.',
        'That evening Ada drew the first star on the hill. She drew it larger than the others, and then, because nobody would see it but her, she drew a second one beside it.',
      ].join('\n\n'),
    },
  ],
};
