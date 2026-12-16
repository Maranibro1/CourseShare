// Ready-made trivias a host can play straight away or copy and edit.

const q = (text, options, correct, time = 20) => ({ text, options, correct, time });

export const LIBRARY = [
  {
    id: 'general-knowledge',
    title: 'General Knowledge',
    topic: 'Everything',
    questions: [
      q('How many continents are there?', ['5', '6', '7', '8'], 2),
      q('What is the largest ocean on Earth?', ['Atlantic', 'Indian', 'Arctic', 'Pacific'], 3),
      q('How many days are in a leap year?', ['364', '365', '366', '367'], 2),
      q('Which planet is known as the Red Planet?', ['Venus', 'Mars', 'Jupiter', 'Mercury'], 1),
      q('Who painted the Mona Lisa?', ['Michelangelo', 'Leonardo da Vinci', 'Raphael', 'Vincent van Gogh'], 1),
      q('What is the hardest natural substance?', ['Gold', 'Iron', 'Diamond', 'Quartz'], 2),
      q('How many sides does a hexagon have?', ['5', '6', '7', '8'], 1),
      q('Which language has the most native speakers?', ['English', 'Spanish', 'Mandarin Chinese', 'Hindi'], 2),
    ],
  },
  {
    id: 'science',
    title: 'Science Starter',
    topic: 'Science',
    questions: [
      q('What is the chemical formula for water?', ['H2O', 'CO2', 'O2', 'NaCl'], 0),
      q('Which gas do plants take in from the air to make food?', ['Oxygen', 'Nitrogen', 'Carbon dioxide', 'Hydrogen'], 2),
      q('What is the centre of an atom called?', ['Electron', 'Nucleus', 'Neutrino', 'Photon'], 1),
      q('Roughly how fast does light travel?', ['30,000 km/s', '150,000 km/s', '300,000 km/s', '1,000,000 km/s'], 2),
      q('Which organ pumps blood around the body?', ['Lungs', 'Liver', 'Heart', 'Kidneys'], 2),
      q('What is the chemical symbol for gold?', ['Go', 'Gd', 'Au', 'Ag'], 2),
      q('How many bones are in an adult human body?', ['186', '206', '226', '256'], 1),
      q('Which force keeps us on the ground?', ['Magnetism', 'Friction', 'Gravity', 'Inertia'], 2),
    ],
  },
  {
    id: 'geography',
    title: 'Around the World',
    topic: 'Geography',
    questions: [
      q('What is the capital of Kenya?', ['Mombasa', 'Nairobi', 'Kisumu', 'Nakuru'], 1),
      q('What is the highest mountain in Africa?', ['Mount Kenya', 'Kilimanjaro', 'Mount Stanley', 'Mount Elgon'], 1),
      q('Which is the largest country by area?', ['Canada', 'China', 'United States', 'Russia'], 3),
      q('What is the capital of Japan?', ['Osaka', 'Kyoto', 'Tokyo', 'Hiroshima'], 2),
      q('Lake Victoria is shared by Kenya, Uganda and which other country?', ['Tanzania', 'Ethiopia', 'Rwanda', 'Burundi'], 0),
      q('Which is the largest hot desert in the world?', ['Gobi', 'Kalahari', 'Sahara', 'Arabian'], 2),
      q('What is the capital of Australia?', ['Sydney', 'Melbourne', 'Canberra', 'Perth'], 2),
      q('In which country is the city of Marrakech?', ['Egypt', 'Tunisia', 'Morocco', 'Algeria'], 2),
    ],
  },
  {
    id: 'football',
    title: 'Football Fever',
    topic: 'Sports',
    questions: [
      q('How many players does each team have on the pitch?', ['9', '10', '11', '12'], 2, 15),
      q('Which country won the 2022 FIFA World Cup?', ['France', 'Argentina', 'Brazil', 'Croatia'], 1),
      q('How long is a normal match, not counting stoppage or extra time?', ['80 minutes', '90 minutes', '100 minutes', '120 minutes'], 1),
      q('Which English club is nicknamed "The Red Devils"?', ['Liverpool', 'Arsenal', 'Manchester United', 'Nottingham Forest'], 2),
      q('How often is the men\'s FIFA World Cup held?', ['Every 2 years', 'Every 3 years', 'Every 4 years', 'Every 5 years'], 2),
      q('Which country hosted the 2010 World Cup?', ['Brazil', 'South Africa', 'Germany', 'Russia'], 1),
      q('Who has won the most Ballon d\'Or awards?', ['Cristiano Ronaldo', 'Lionel Messi', 'Michel Platini', 'Johan Cruyff'], 1),
      q('Which card sends a player off?', ['Yellow', 'Red', 'Green', 'Blue'], 1, 10),
    ],
  },
  {
    id: 'tech',
    title: 'Tech & Internet',
    topic: 'Technology',
    questions: [
      q('What does "www" stand for in a web address?', ['World Wide Web', 'Wide World Web', 'Web World Wide', 'World Web Wide'], 0),
      q('Who started Microsoft with Paul Allen?', ['Steve Jobs', 'Bill Gates', 'Larry Page', 'Mark Zuckerberg'], 1),
      q('What does CPU stand for?', ['Central Processing Unit', 'Computer Personal Unit', 'Central Power Unit', 'Core Processing Utility'], 0),
      q('Which company makes the iPhone?', ['Samsung', 'Google', 'Apple', 'Nokia'], 2),
      q('What does HTML stand for?', ['HyperText Markup Language', 'High Tech Modern Language', 'HyperTool Multi Language', 'Home Text Making Language'], 0),
      q('Which Kenyan mobile money service launched in 2007?', ['M-Pesa', 'Airtel Money', 'T-Kash', 'Equitel'], 0),
      q('How many bits are in a byte?', ['4', '8', '16', '32'], 1, 15),
      q('Which symbol is in every email address?', ['#', '@', '&', '%'], 1, 10),
    ],
  },
];
