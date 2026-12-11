// Reading passages. "The Rainbow Passage" is from Fairbanks (1960), the standard
// reading passage used in speech and voice assessment. All other passages were
// written for StutterNoMore.
export const AUDIENCES = [
  { id: 'kids', label: 'Kids (5–9)' },
  { id: 'teens', label: 'Teens' },
  { id: 'adults', label: 'Adults' },
  { id: 'seniors', label: 'Seniors' },
  { id: 'work', label: 'Work & school' },
  { id: 'standard', label: 'Standard test passages' },
];

export const LANGS = [
  { id: 'en', label: 'English', speech: 'en-US' },
  { id: 'es', label: 'Español', speech: 'es-ES' },
  { id: 'fr', label: 'Français', speech: 'fr-FR' },
  { id: 'pt', label: 'Português', speech: 'pt-BR' },
  { id: 'de', label: 'Deutsch', speech: 'de-DE' },
  { id: 'fil', label: 'Filipino', speech: 'fil-PH' },
];

export const PASSAGES = [
  { id: 'rainbow', title: 'The Rainbow Passage', audience: 'standard', lang: 'en', level: 3, focus: 'Full sound coverage',
    text: 'When the sunlight strikes raindrops in the air, they act as a prism and form a rainbow. The rainbow is a division of white light into many beautiful colors. These take the shape of a long round arch, with its path high above, and its two ends apparently beyond the horizon. There is, according to legend, a boiling pot of gold at one end. People look, but no one ever finds it. When a man looks for something beyond his reach, his friends say he is looking for the pot of gold at the end of the rainbow.' },
  { id: 'counting', title: 'Counting and days', audience: 'standard', lang: 'en', level: 1, focus: 'Automatic speech',
    text: 'One, two, three, four, five, six, seven, eight, nine, ten. Monday, Tuesday, Wednesday, Thursday, Friday, Saturday, Sunday. January, February, March, April, May, June.' },
  { id: 'kitchen', title: 'The Kitchen Window', audience: 'standard', lang: 'en', level: 2, focus: 'Everyday words',
    text: 'Every morning my aunt opens the kitchen window and puts the kettle on. Birds land on the fence and wait for the bread she throws them. By seven the house smells of coffee and toast. She reads the paper slowly, one page at a time, and tells anyone who will listen what the weather will do. Most days she is right.' },

  { id: 'k-turtle', title: 'Tom the Turtle', audience: 'kids', lang: 'en', level: 1, focus: 'Slow, smooth talking',
    text: 'Tom is a turtle. Tom walks slow. Tom talks slow too. He says, "Hello, my friend." His friend is a fish. The fish says, "Hello, Tom!" They swim and walk all day. Slow and smooth is the turtle way.' },
  { id: 'k-balloon', title: 'My Red Balloon', audience: 'kids', lang: 'en', level: 1, focus: 'Easy starts on vowels',
    text: 'I have a red balloon. It is up, up, up in the air. A bird sees it. An owl sees it. All my friends see it. I hold it with my hand. I am happy with my red balloon.' },
  { id: 'k-park', title: 'A Day at the Park', audience: 'kids', lang: 'en', level: 2, focus: 'Gentle P, B, T, D sounds',
    text: 'Ben and Pia go to the park. They play on the big blue slide. Dad pushes them on the swing. Then they eat peanut butter sandwiches on a bench. A puppy runs by with a ball. Ben laughs. Pia laughs too. What a good day!' },
  { id: 'k-moon', title: 'Mia and the Moon', audience: 'kids', lang: 'en', level: 2, focus: 'Smooth M and N sounds',
    text: 'Mia looks at the moon at night. "Moon, are you lonely?" she asks. The moon does not answer, but it shines a little more. Mia waves. "Good night, moon. I will see you tomorrow." Then she climbs into bed with her teddy bear named Milo.' },

  { id: 't-game', title: 'The Final Level', audience: 'teens', lang: 'en', level: 2, focus: 'Phrasing and pauses',
    text: 'It took me three weeks to reach the final level. My hands were sweating, my friends were watching, and the timer showed ten seconds left. I took a breath, waited for the gap, and jumped. The screen went white. Then the words appeared: level complete. Everyone in the room shouted at once.' },
  { id: 't-first', title: 'First Day', audience: 'teens', lang: 'en', level: 2, focus: 'Saying your name',
    text: 'On the first day of school the teacher asked us to say our names and one thing we like. When it was my turn I said, slowly, "My name is Sam, and I like drawing comics." Nobody laughed. A girl at the back said she liked comics too. We have been friends ever since.' },
  { id: 't-music', title: 'Learning Guitar', audience: 'teens', lang: 'en', level: 3, focus: 'Light contacts',
    text: 'Learning guitar is mostly about patience. At first your fingers hurt, the chords sound like a box of spoons, and you think about quitting every day. Then one evening a song comes out right. Not perfect, but right. That moment is worth every sore fingertip.' },

  { id: 'a-coffee', title: 'Morning Routine', audience: 'adults', lang: 'en', level: 1, focus: 'Easy onset',
    text: 'I usually wake up at six. I open the curtains, drink a glass of water, and make a cup of coffee. While the coffee cools, I answer a few messages and look at the day ahead. On good days I go for a walk before work. On busy days I eat breakfast standing up.' },
  { id: 'a-city', title: 'A City at Night', audience: 'adults', lang: 'en', level: 2, focus: 'Continuous voicing',
    text: 'A city at night has its own kind of music. Buses sigh at every stop, a dog barks somewhere far away, and music leaks out of a restaurant as the door swings open. Windows glow in the tall buildings, each one a small story. Some people are just getting home. Others are only getting started.' },
  { id: 'a-ocean', title: 'The Ocean', audience: 'adults', lang: 'en', level: 3, focus: 'Long phrases on one breath',
    text: 'The ocean covers more than seventy percent of the surface of the Earth, and yet most of it has never been explored by people. Sunlight fades within a few hundred meters, and below that lies a world of cold, dark water, crushing pressure and strange animals that make their own light. Scientists sometimes say we know more about the surface of the Moon than about the floor of our own seas.' },
  { id: 'a-recipe', title: 'Grandmother\'s Soup', audience: 'adults', lang: 'en', level: 2, focus: 'Feared first sounds: S, G, P',
    text: 'My grandmother never used a recipe for her chicken soup. She put a whole chicken in a big pot, covered it with cold water, and added onions, carrots, celery, garlic and a handful of parsley. Then she let it simmer for hours while the whole house filled with the smell. Every time I make it, I get a little closer to hers.' },

  { id: 's-garden', title: 'The Garden', audience: 'seniors', lang: 'en', level: 1, focus: 'Relaxed, slow reading',
    text: 'Every spring I plant tomatoes along the back fence. My wife used to say I planted far too many. She was right, of course. By August we gave them away to the neighbours, to the mail carrier and to anyone who stopped to say hello. The garden is smaller now, but I still plant too many.' },
  { id: 's-radio', title: 'The Old Radio', audience: 'seniors', lang: 'en', level: 2, focus: 'Phrasing',
    text: 'When I was a child, our family gathered around a wooden radio in the evening. My father turned the dial slowly until a voice came through the crackle. We listened to the news, to music and to stories that made us lean in close. There were no pictures, so we made our own in our heads. I think they were better.' },
  { id: 's-letter', title: 'A Letter to My Grandson', audience: 'seniors', lang: 'en', level: 2, focus: 'Warm, easy voice',
    text: 'Dear Michael, your grandmother and I were so happy to see you last Sunday. You have grown so tall. Remember that being kind is more important than being right, and that it is never too late to learn something new. I am learning to use this tablet, as you can see. Write back soon. With love, Grandpa.' },

  { id: 'w-intro', title: 'Introducing Yourself', audience: 'work', lang: 'en', level: 2, focus: 'Name and job title',
    text: 'Good morning, everyone. My name is Jordan, and I work on the customer support team. I have been here for about two years. Before that, I worked in a hotel, which taught me a lot about patience. Outside of work I enjoy cooking and hiking. I am looking forward to working with all of you on this project.' },
  { id: 'w-interview', title: 'Interview Answer', audience: 'work', lang: 'en', level: 3, focus: 'Confident pacing',
    text: 'One of my strengths is that I stay calm under pressure. In my last job we had a deadline moved forward by a whole week. Instead of panicking, I broke the work into small pieces, checked in with the team every morning, and asked for help early. We delivered on time, and the client asked for us by name on the next project.' },
  { id: 'w-class', title: 'Class Presentation', audience: 'work', lang: 'en', level: 3, focus: 'Pausing at commas',
    text: 'Today I am going to talk about the history of the bicycle. The first bicycles, built in the early eighteen hundreds, had no pedals at all. Riders pushed themselves along with their feet. Pedals came later, then chains, then air-filled tires. Each change made riding faster, safer and more comfortable, and helped turn the bicycle into one of the most popular machines in the world.' },

  { id: 'es-1', title: 'La mañana', audience: 'adults', lang: 'es', level: 1, focus: 'Inicio suave',
    text: 'Cada mañana abro la ventana y respiro el aire fresco. Hago un café, miro el cielo y pienso en el día. A veces salgo a caminar por el parque antes de trabajar. Hablo despacio, sin prisa, y dejo que las palabras salgan con calma.' },
  { id: 'es-2', title: 'El mercado', audience: 'adults', lang: 'es', level: 2, focus: 'Frases largas',
    text: 'Los sábados voy al mercado con mi madre. Compramos tomates, pan, queso y flores para la mesa. La señora de la fruta siempre nos regala una naranja. Hay música, gente que ríe y niños que corren entre los puestos. Es mi lugar favorito de la ciudad.' },
  { id: 'fr-1', title: 'Le matin', audience: 'adults', lang: 'fr', level: 1, focus: 'Attaque douce',
    text: 'Chaque matin, j\'ouvre la fenêtre et je respire doucement. Je prépare un café, je regarde le ciel et je pense à ma journée. Je parle lentement, sans me presser, et je laisse les mots venir tranquillement.' },
  { id: 'pt-1', title: 'A manhã', audience: 'adults', lang: 'pt', level: 1, focus: 'Início suave',
    text: 'Toda manhã eu abro a janela e respiro o ar fresco. Faço um café, olho para o céu e penso no meu dia. Falo devagar, sem pressa, e deixo as palavras saírem com calma.' },
  { id: 'de-1', title: 'Der Morgen', audience: 'adults', lang: 'de', level: 1, focus: 'Weicher Stimmeinsatz',
    text: 'Jeden Morgen öffne ich das Fenster und atme die frische Luft ein. Ich mache mir einen Kaffee, schaue in den Himmel und denke an den Tag. Ich spreche langsam, ohne Eile, und lasse die Worte ruhig kommen.' },
  { id: 'fil-1', title: 'Ang Umaga', audience: 'adults', lang: 'fil', level: 1, focus: 'Mahinahong simula',
    text: 'Tuwing umaga, binubuksan ko ang bintana at huminga ako nang malalim. Nagtitimpla ako ng kape at tumitingin sa langit. Dahan-dahan akong nagsasalita, walang pagmamadali, at hinahayaan kong lumabas nang mahinahon ang mga salita.' },
  { id: 'fil-2', title: 'Sa Palengke', audience: 'adults', lang: 'fil', level: 2, focus: 'Mahahabang parirala',
    text: 'Tuwing Sabado, pumupunta kami ni Nanay sa palengke. Bumibili kami ng isda, gulay, at prutas. Laging nagbibigay ng saging ang tindera sa amin. Maingay pero masaya ang palengke, at doon ko natutunang makipag-usap nang may tiwala sa sarili.' },
];
