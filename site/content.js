const sampleEvents = [
  {
    id: 'sample-0',
    title: 'Cloud Computing 101',
    starts: '2027-01-16T14:00',
    duration: 90,
    category: 'Workshop',
    venue: 'Cloud Lab',
    description:
      'Explore regions, storage and compute. Work in pairs to map a student project to AWS services.',
  },
  {
    id: 'sample-1',
    title: 'Going Serverless with Lambda',
    starts: '2027-01-23T14:00',
    duration: 90,
    category: 'Hands-on lab',
    venue: 'Room 204',
    description:
      'Write a small event handler and test it with sample data in a guided AWS Lambda lab.',
  },
  {
    id: 'sample-2',
    title: 'Databases on AWS',
    starts: '2027-02-06T14:00',
    duration: 90,
    category: 'Tech talk',
    venue: 'Auditorium',
    description: 'Compare relational and key-value databases through a campus library project.',
  },
  {
    id: 'sample-3',
    title: 'Host a Website on S3',
    starts: '2027-02-13T14:00',
    duration: 90,
    category: 'Workshop',
    venue: 'Cloud Lab',
    description: 'Learn how S3 and CloudFront deliver static websites to visitors.',
  },
  {
    id: 'sample-4',
    title: 'Serverless Project Jam',
    starts: '2027-02-20T14:00',
    duration: 90,
    category: 'Meetup',
    venue: 'Room 204',
    description: 'Bring a project idea and work with peers to sketch a serverless architecture.',
  },
  {
    id: 'sample-5',
    title: 'DynamoDB Essentials',
    starts: '2027-02-27T14:00',
    duration: 90,
    category: 'Hands-on lab',
    venue: 'Cloud Lab',
    description: 'Model a student directory, select keys and practice simple queries.',
  },
];

const photos = [
  '1540575467063-178a50c2df87',
  '1519389950473-47ba0277781c',
  '1511578314322-379afb476865',
  '1531482615713-2afd69097998',
  '1552664730-d307ca884978',
  '1517245386807-bb43f82c33c4',
  '1522071820081-009f0129c71c',
  '1555066931-4365d14bab8c',
  '1558494949-ef010cbdcc31',
].map((id) => 'photos/' + id + '.jpg');

const domains = [
  [
    'code',
    'Technical',
    'Build projects and lead workshops in cloud computing, development, DevOps, AI and data engineering.',
  ],
  [
    'megaphone',
    'Social Media',
    'Plan campaigns, create posts and cover club events on social media.',
  ],
  [
    'pen-line',
    'Content Writer',
    'Write event announcements, workshop guides and stories about student projects.',
  ],
];

const sampleRecaps = [
  {
    title: 'Cloud Community Day',
    date: '12 Dec 2026',
    images: [0, 2, 4],
    recap:
      'Student teams presented their first cloud projects and walked through the architecture behind each demo.',
    reviews: [
      'The live demo helped me understand why the team put CloudFront in front of S3.',
      'I brought a sketch of my project and left with a much simpler design.',
    ],
  },
  {
    title: 'First Deployment Workshop',
    date: '21 Nov 2026',
    images: [3, 7, 1],
    recap:
      'Pairs built a portfolio page and worked through permissions, hosting and the first deployment together.',
    reviews: [
      'My page finally loaded after we fixed a missing index file.',
      'I liked pairing up. A little more time for debugging would have helped.',
    ],
  },
  {
    title: 'Campus Project Sprint',
    date: '17 Oct 2026',
    images: [6, 5, 8],
    recap:
      'Teams prototyped tools for campus life, from a library search page to an event calendar.',
    reviews: [
      'Our mentor helped us narrow the project down to one useful feature.',
      'Seeing the other teams present gave me ideas for our next version.',
    ],
  },
];
