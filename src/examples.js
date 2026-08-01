export const EXAMPLE_TYPE_LABELS = {
  standard: "基本",
  conversation: "会話",
  question: "質問",
};

export const EXTRA_EXAMPLES = {
  achieve: {
    conversation: "You can achieve a lot with a little practice each day.",
    question: "What would you like to achieve this year?",
  },
  avoid: {
    conversation: "Let's leave early to avoid the traffic.",
    question: "How can we avoid making the same mistake?",
  },
  continue: {
    conversation: "Please continue; I want to hear the rest.",
    question: "Will you continue studying English next year?",
  },
  depend: {
    conversation: "It may depend on how much time we have.",
    question: "Does the price depend on the season?",
  },
  improve: {
    conversation: "Your English will improve if you use it often.",
    question: "What skill would you most like to improve?",
  },
  manage: {
    conversation: "Don't worry; I'll manage somehow.",
    question: "How did you manage to finish so quickly?",
  },
  prepare: {
    conversation: "I'll prepare some snacks before they arrive.",
    question: "What should we prepare for the trip?",
  },
  prevent: {
    conversation: "This cover will prevent the screen from getting scratched.",
    question: "What can we do to prevent accidents?",
  },
  promise: {
    conversation: "I promise I'll be there on time.",
    question: "Can you promise not to tell anyone?",
  },
  realize: {
    conversation: "I just realized that I left my keys at home.",
    question: "When did you realize you wanted to change jobs?",
  },
  apply: {
    conversation: "I'm going to apply for that design course.",
    question: "When is the best time to apply?",
  },
  arrange: {
    conversation: "I'll arrange everything and send you the details.",
    question: "Could you arrange a taxi for six o'clock?",
  },
  compare: {
    conversation: "Let's compare our answers after class.",
    question: "How does this model compare with the older one?",
  },
  complete: {
    conversation: "I need one more hour to complete the report.",
    question: "Did you complete all the exercises?",
  },
  concentrate: {
    conversation: "It's easier to concentrate in the library.",
    question: "Can you concentrate with music playing?",
  },
  develop: {
    conversation: "I'd like to develop my presentation skills.",
    question: "How can we develop a better study habit?",
  },
  experience: {
    conversation: "That was the best travel experience I've ever had.",
    question: "Do you have any experience working with children?",
  },
  organize: {
    conversation: "Let's organize the files before the meeting.",
    question: "Who will organize the welcome party?",
  },
  participate: {
    conversation: "I hope you'll participate in our next event.",
    question: "Would you like to participate in the workshop?",
  },
  provide: {
    conversation: "We can provide more information by email.",
    question: "Does the hotel provide free breakfast?",
  },
  communicate: {
    conversation: "We usually communicate through a group chat.",
    question: "How do you communicate with overseas clients?",
  },
  complain: {
    conversation: "I don't like to complain, but the room is very cold.",
    question: "Who should I contact if I need to complain?",
  },
  describe: {
    conversation: "It's hard to describe how beautiful the view was.",
    question: "How would you describe your ideal weekend?",
  },
  explain: {
    conversation: "I'll explain everything when we meet.",
    question: "Could you explain that rule one more time?",
  },
  introduce: {
    conversation: "Let me introduce my friend Aya.",
    question: "Would you introduce me to your manager?",
  },
  mention: {
    conversation: "Did I mention that I'm moving next month?",
    question: "Why didn't you mention this earlier?",
  },
  recommend: {
    conversation: "I highly recommend the soup here.",
    question: "Which book would you recommend for beginners?",
  },
  remind: {
    conversation: "Can you remind me after lunch?",
    question: "Does this song remind you of school?",
  },
  reply: {
    conversation: "I'll reply as soon as I know the answer.",
    question: "Why didn't you reply to my message?",
  },
  suggest: {
    conversation: "I suggest we take a short break.",
    question: "What would you suggest for a first visit?",
  },
  confident: {
    conversation: "You'll feel more confident after some practice.",
    question: "What makes you feel confident before a test?",
  },
  disappointed: {
    conversation: "I was disappointed, but I'll try again.",
    question: "Were you disappointed with the result?",
  },
  embarrassed: {
    conversation: "Don't be embarrassed; everyone makes mistakes.",
    question: "Have you ever felt embarrassed in a meeting?",
  },
  encourage: {
    conversation: "We should encourage each other to speak English.",
    question: "How can teachers encourage quiet students?",
  },
  familiar: {
    conversation: "That name sounds familiar.",
    question: "Are you familiar with this part of the city?",
  },
  generous: {
    conversation: "That was very generous of you.",
    question: "Why is she always so generous with her time?",
  },
  patient: {
    conversation: "Please be patient; the page is still loading.",
    question: "Can you be patient for a few more minutes?",
  },
  relationship: {
    conversation: "We have a good working relationship.",
    question: "How has your relationship with your team changed?",
  },
  responsible: {
    conversation: "I'm responsible for booking the meeting room.",
    question: "Who is responsible for updating the website?",
  },
  support: {
    conversation: "Thank you for always being there to support me.",
    question: "How can we support local businesses?",
  },
  advantage: {
    conversation: "The main advantage is that you can study anywhere.",
    question: "What is the biggest advantage of working from home?",
  },
  behavior: {
    conversation: "I was surprised by his behavior at dinner.",
    question: "How can we encourage better behavior online?",
  },
  benefit: {
    conversation: "You'll benefit from practising a little every day.",
    question: "Who will benefit most from this new service?",
  },
  choice: {
    conversation: "It's your choice, so take your time.",
    question: "Which choice would be better for our budget?",
  },
  community: {
    conversation: "Our community is planning a summer festival.",
    question: "How can young people help their community?",
  },
  environment: {
    conversation: "A quiet environment helps me focus.",
    question: "What can schools do to protect the environment?",
  },
  influence: {
    conversation: "Her advice had a big influence on my decision.",
    question: "Who has had the greatest influence on your life?",
  },
  opportunity: {
    conversation: "This job is a great opportunity for you.",
    question: "Have you had an opportunity to use English at work?",
  },
  solution: {
    conversation: "I think I've found a simple solution.",
    question: "Can you think of another solution to the problem?",
  },
  tradition: {
    conversation: "We follow this tradition every New Year.",
    question: "Is there a special tradition in your family?",
  },
};

export function examplesFor(word) {
  const extra = EXTRA_EXAMPLES[word.id] ?? {};
  return [
    { type: "standard", label: EXAMPLE_TYPE_LABELS.standard, text: word.example },
    { type: "conversation", label: EXAMPLE_TYPE_LABELS.conversation, text: extra.conversation ?? word.example },
    { type: "question", label: EXAMPLE_TYPE_LABELS.question, text: extra.question ?? word.example },
  ];
}

export function selectExample(word, type = "random", random = Math.random) {
  const examples = examplesFor(word);
  if (type === "random") return examples[Math.floor(random() * examples.length)];
  return examples.find((example) => example.type === type) ?? examples[0];
}
