// "Find Stormy" dialogue (the scenario where Stormy is lost; see src/services/scenarios.ts).
// Same knots and variables as find_lilly.ink; read the notes at the top of that file.
// The story: Stormy chased a butterfly to the goats and curled up in the warm hay by the barn.
// Clues: her collar bell by the library box, tiny paw prints in the mud, gray fur on the goat
// fence. Lilly sniffs the way at the end.

VAR stage = "intro"
VAR leader = "Amelia"
VAR other = "Madison"
VAR parent_name = "Dad"
VAR parent2_name = "Mom"
VAR friend1_name = "Ellie"
VAR friend2_name = "Marge"
VAR friend3_name = "Olivia"
VAR dog = "Lilly"
VAR cat = "Stormy"
VAR cat2 = "Cubby"
VAR pet = "Stormy"
VAR guide = "Lilly"
// which hint this is when the twins are stuck: "1" a nudge, "2" exactly where to go
VAR hint = "1"
// which clue the twins follow first: "field" (clue 1, near home) or "street" (clue 2). Their friends
// answer differently, because the clue that comes next is a different one
VAR route = "field"
// set by the choice at the end of the opening talk, for the game to act on: "field" or "street"
VAR outcome = ""

=== intro ===
# speaker: {parent2_name}
{leader}! {other}! Have you seen {cat}?
# speaker: {parent_name}
Her breakfast is still in the bowl... and {cat} never skips breakfast.
# speaker: {other}
Oh no! Where could she be?
# speaker: {leader}
Maybe she's chasing something again. Let's go find her!
# speaker: {parent2_name}
She can't have gone far. Look around for clues, and ask your friends.
# speaker: {parent_name}
{dog} and I will stay here in case she comes back. Good luck, you two!
# speaker: {leader}
Where should we look first?
-> choice
= choice
+ [The little library box]
  ~ outcome = "field"
  # speaker: {other}
  Good idea! She loves to sit there.
+ [Up the street]
  ~ outcome = "street"
  # speaker: {other}
  Good idea! Butterflies love those front yards.
- -> END

=== parent ===
{ stage:
- "go_home":
  # speaker: {parent_name}
  You found her!! Inside, quick, before she spots another butterfly.
- "done":
  { shuffle:
  - Best cat-finders in the whole neighborhood. # speaker: {parent_name}
  - The whole neighborhood is yours to explore. Just be home for dinner! # speaker: {parent_name}
  - Have you tried the trampoline yet? Or the bikes? # speaker: {parent_name}
  }
- else:
  { shuffle:
  - Keep looking! We'll call on the walkie-talkie if you get stuck. # speaker: {parent_name}
  - {cat} always comes running for the treat bag. Shake shake shake! # speaker: {parent_name}
  - {dog} keeps sniffing {cat}'s bed. She misses her too. # speaker: {parent_name}
  }
}
-> END

=== parent2 ===
{ stage:
- "go_home":
  # speaker: {parent2_name}
  There she is! Oh, {cat}, you've got hay in your fur!
- "done":
  { shuffle:
  - I'm so proud of you two. # speaker: {parent2_name}
  - Go have an adventure, girls. Wave to the neighbors! # speaker: {parent2_name}
  - {pet} is curled up for a nap. What a day! # speaker: {parent2_name}
  }
- else:
  { shuffle:
  - Cats love warm, cozy hiding spots. # speaker: {parent2_name}
  - Your friends see everything. Ask them! # speaker: {parent2_name}
  - Stay on the sidewalk and look both ways, girls. # speaker: {parent2_name}
  }
}
-> END

=== clue1 ===
# speaker: {leader}
Listen... jingle jingle! It's {cat}'s bell, by the little library box!
# speaker: {other}
She loves sitting on top of it. Let's ask {friend1_name}. She sees everything from her front yard.
-> END

=== friend1 ===
{ stage:
- "ask_friend1":
  { route == "street":
    # speaker: {friend1_name}
    {friend2_name} just called me on the walkie-talkie. {cat} is on the run!
    # speaker: {leader}
    Did she come this way?
    # speaker: {friend1_name}
    YES! She chased a butterfly right over my flowers. They went to see the goats!
    # speaker: {other}
    The goats? {cat} is scared of goats!
    # speaker: {friend1_name}
    Not when there's a butterfly! Go check the goat fence!
  - else:
    # speaker: {friend1_name}
    Hi {leader}! Hi {other}! What's wrong?
    # speaker: {leader}
    {cat} is missing! Have you seen her?
    # speaker: {friend1_name}
    YES! A fluffy gray cat was chasing a butterfly this morning!
    # speaker: {friend1_name}
    She went up the street, past the muddy spot.
  }
  -> choice
- "done":
  { shuffle:
  - You found {pet}! I knew you would! # speaker: {friend1_name}
  - Now that {pet} is home, go explore! There is so much to do around here. # speaker: {friend1_name}
  }
  -> END
- else:
  # speaker: {friend1_name}
  { shuffle:
  - Did you know cats sleep for most of the day? {cat} is probably napping somewhere! # speaker: {friend1_name}
  - When we find {cat}, can I pet her? # speaker: {friend1_name}
  - Go go go, you two! # speaker: {friend1_name}
  }
  -> END
}
= choice
+ [Thanks, {friend1_name}!]
  # speaker: {friend1_name}
  Good luck! Tell me when you find her!
+ [Want to help us look?]
  # speaker: {friend1_name}
  I have to stay home, but I'll keep watch from here!
- -> END

=== clue2 ===
# speaker: {other}
Paw prints in the mud! Tiny ones.
# speaker: {leader}
Too small for {dog}. These are {cat}'s! They go toward {friend2_name}'s house.
-> END

=== friend2 ===
{ stage:
- "ask_friend2":
  { route == "street":
    # speaker: {friend2_name}
    Are you looking for {cat}? A gray cat zoomed right past my bike!
    # speaker: {friend2_name}
    She was chasing a butterfly back to your house, by the little library box.
    # speaker: {other}
    She loves that box! Let's go!
  - else:
    # speaker: {friend2_name}
    Are you looking for {cat}? A gray cat zoomed right past my bike!
    # speaker: {friend2_name}
    She was chasing a butterfly over by the goats.
    # speaker: {other}
    The goats? {cat} is scared of goats!
    # speaker: {friend2_name}
    Not when there's a butterfly! Go check the goat fence!
  }
- "done":
  { shuffle:
  - {pet} is safe! Best day ever! # speaker: {friend2_name}
  - Have you been to the little library box? It has great books. # speaker: {friend2_name}
  }
  -> END
- else:
  { shuffle:
  - Watch my cartwheel! ...okay, after we find {cat}. # speaker: {friend2_name}
  - {cat} is so fluffy she looks like a cloud with legs. # speaker: {friend2_name}
  - You two are the best searchers ever. # speaker: {friend2_name}
  }
}
-> END

=== clue3 ===
# speaker: {leader}
Gray fluff, stuck on the goat fence!
# speaker: {other}
That's {cat}'s fur! She squeezed through here. Let's ask {friend3_name}. She knows everything about {cat}.
-> END

=== friend3 ===
{ stage:
- "ask_friend3":
  # speaker: {friend3_name}
  Was that {cat}? A gray ball of fluff just zoomed past me!
  # speaker: {leader}
  We found her fur on the goat fence.
  # speaker: {friend3_name}
  After all that running, a cat looks for somewhere warm and cozy. Like a big pile of hay!
  # speaker: {other}
  The barn! It's full of hay.
  # speaker: {friend3_name}
  {dog}'s nose can find anything. Go get {dog} and follow her!
- "done":
  { shuffle:
  - Yay, {pet} is home! You two were amazing. # speaker: {friend3_name}
  - The court is free if you want to shoot some hoops! # speaker: {friend3_name}
  }
  -> END
- else:
  { shuffle:
  - Want to see my new drawing? It's a dog with wings. # speaker: {friend3_name}
    Ta-da! I call it Super {dog}! # speaker: {friend3_name} # show: drawing
  - I hope {cat} is okay! # speaker: {friend3_name}
  - I'm drawing {cat} next. With a crown. # speaker: {friend3_name}
  }
}
-> END

=== lilly ===
// Lilly waits at home, then sniffs the way to Stormy (stage find_pet)
{ stage:
- "find_pet":
  { shuffle:
  - Sniff sniff sniff! ({dog} has her nose to the ground.) # speaker: {dog}
  - WOOF! ({dog} wags her tail and trots ahead.) # speaker: {dog}
  }
- else:
  { shuffle:
  - Woof? ({dog} sniffs {cat}'s empty bed.) # speaker: {dog}
  - (happy wiggles) # speaker: {dog}
  }
}
-> END

=== cubby ===
// Cubby naps by the house the whole time
{ shuffle:
- Prrrrr... ({cat2} purrs and rolls over for a belly rub.) # speaker: {cat2}
- Mrow? ({cat2} blinks slowly. That means "I love you" in cat.) # speaker: {cat2}
- ({cat2} is far too comfy to help look for {cat} right now.) # speaker: {cat2}
}
-> END

=== stormy ===
// Stormy, once the twins have found her (she is hidden until then)
{ stage:
- "go_home":
  { shuffle:
  - Mew! ({cat} has a piece of hay stuck to her ear.) # speaker: {cat}
  - Prrrrrr. ({cat} purrs like a tiny motor. She is glad you came.) # speaker: {cat}
  }
- else:
  { shuffle:
  - Mrrp! ({cat} is watching for butterflies. Just watching. For now.) # speaker: {cat}
  - Prrrrr... ({cat} bumps her head on {leader}'s hand. Cat for "thank you".) # speaker: {cat}
  }
}
-> END

=== seen_clue1 ===
// Near misses (src/services/near-miss.ts): the twins see {cat}, and she dashes off
# speaker: {other}
{cat}! She's right there, by the library box!
# speaker: {cat}
Mrrp! (A butterfly lands on her tail. She spins around and around, then runs after it!)
-> END

=== seen_clue2 ===
# speaker: {leader}
It's {cat}! She's sneaking up on a butterfly.
# speaker: {cat}
Mrrp! (Pounce! Miss! The butterfly flies off, and so does {cat}!)
-> END

=== seen_clue3 ===
# speaker: {other}
Shh! {cat} is right there. Tiptoe...
# speaker: Goat
MEEEH!
# speaker: {cat}
Mrrow?! ({cat} jumps straight up and zooms away!)
-> END

=== seen_pet1 ===
# speaker: {cat}
Mew? (The butterfly is sitting on {cat}'s nose. She can't see a thing!)
# speaker: {leader}
Now's our chance!
# speaker: {cat}
Achoo! (The butterfly takes off, and {cat} runs after it, to the barn!)
-> END

=== reunion ===
# speaker: {cat}
Mrrrow!
# speaker: {leader}
{cat}!!! You were hiding in the hay!
# speaker: {other}
You silly kitty. You're all covered in straw!
# speaker: {cat}
Prrrrrr... ({cat} rubs against your legs.)
# speaker: {dog}
WOOF!
# speaker: {leader}
Good nose, {dog}! Come on, {cat}. Let's go home!
-> END

=== home_end ===
# speaker: {parent2_name}
{cat}! You're home! Let's get that hay out of your fur.
# speaker: {parent_name}
Thank you, girls. And {dog}, you get a treat too.
# speaker: {other}
Can we have a snack now?
# speaker: {leader}
Wait. What is {pet} holding?
-> END

=== goat ===
// The goats in the pasture by the dead end. The twins talk to them over the fence.
{ stage:
- "done":
  { shuffle:
  - Meeeh! (The goat is happy {pet} is home. Probably.) # speaker: Goat
  - Mehehehe! (The goat does a little hop. Goats love good news.) # speaker: Goat
  }
- "find_pet":
  { shuffle:
  - Meeeh! (The goat looks at the barn. Something small and gray is in the hay!) # speaker: Goat
  - Mehh! (The goat points its horns at the barn. Go look!) # speaker: Goat
  }
- "go_home":
  Meeeh! (The goat and {cat} stare at each other. Nobody blinks.) # speaker: Goat
- else:
  { shuffle:
  - Meeeh! (The goat saw a tiny gray kitten chasing a butterfly!) # speaker: Goat
  - Mehh? (The goat nibbles the fence. Is that gray fur stuck on it?) # speaker: Goat
  - Meh-eh-eh! (The goat would like to eat that butterfly. Wait, no. Goats eat grass.) # speaker: Goat
  }
}
-> END

=== horse ===
// The two horses in the pasture by the dead end.
{ stage:
- "done":
  { shuffle:
  - Neigh! (The horse tosses its mane. Hooray for {pet}!) # speaker: Horse
  - Pfffbbt. (The horse blows a happy raspberry.) # speaker: Horse
  }
- "find_pet":
  { shuffle:
  - Neigh! (The horse looks at the barn. That's where the warm hay is.) # speaker: Horse
  - Hrrrm. (The horse heard a tiny "mew" from the barn.) # speaker: Horse
  }
- "go_home":
  Nicker. (The horse sniffs {cat}. {cat} sneezes.) # speaker: Horse
- else:
  { shuffle:
  - Neigh! (The horse saw a butterfly flutter by... and a gray kitten bouncing after it!) # speaker: Horse
  - Pfffbbt. (The horse thinks kittens are very small horses.) # speaker: Horse
  - Nicker. (The horse swishes its tail. Check the goat fence!) # speaker: Horse
  }
}
Nicker? (The horse nods at the pasture gate. Come in and hop on for a ride!) # speaker: Horse
-> END

=== bike_ride ===
// Riding a bike up to Mom or Dad and pressing Action: they come along on a family bike ride.
# speaker: {parent_name}
Bikes out? Count us in! Let's all go for a family bike ride.
# speaker: {parent2_name}
We'll ride to the roundabout, go around it, and come back home. Stay right behind us!
# speaker: {leader}
Let's go! {other}, ring your bell!
-> END

=== bike_ride_end ===
// Back home after the family bike ride.
# speaker: {parent_name}
What a ride! You two are great on your bikes.
# speaker: {parent2_name}
Our bikes go back in the garage. Yours can stay out for more riding!
-> END

// ---- Neighbors who walk around the neighborhood (src/services/strollers.ts). Made-up people,
// the same in every scenario. They stop and chat when a twin talks to them.

=== jogger ===
{ stage:
- "done":
  { shuffle:
  - You found {pet}? Woo-hoo! That deserves a victory lap! # speaker: Jogger
  - Hi, {leader}! I heard the good news about {pet}. High five! # speaker: Jogger
  }
- "go_home":
  Hey, there's {pet}! Better get home, your family will be so happy! # speaker: Jogger
- else:
  { shuffle:
  - Hi there! Just doing my morning jog. Three more laps to go! # speaker: Jogger
  - Whew! Hi, {leader}! Hi, {other}! Running is fun, but I need a little break. # speaker: Jogger
  - Looking for {pet}? I haven't seen {pet} on my run. Try asking your friends! # speaker: Jogger
  - Did you know running makes your heart strong? Want to race to the next driveway? Ha ha, just kidding! # speaker: Jogger
  }
}
-> END

=== mail_carrier ===
{ stage:
- "done":
  { shuffle:
  - {pet} is home safe? That's the best news on my whole route today! # speaker: Mail carrier
  - Hello again, {leader}! I'll have your family's mail there soon. # speaker: Mail carrier
  }
- "go_home":
  Well hello, {pet}! Off you go home now, all of you. # speaker: Mail carrier
- else:
  { shuffle:
  - Good day, {leader}! Rain or shine, the mail gets delivered. # speaker: Mail carrier
  - My bag is full of letters and birthday cards today. Somebody's going to be happy! # speaker: Mail carrier
  - Lost {pet}? Oh no! I'll keep my eyes open on my route. Your friends might know something too. # speaker: Mail carrier
  - Hi, {other}! I know every mailbox on this street. Some of them even have flags! # speaker: Mail carrier
  }
}
-> END

=== dog_walker ===
{ stage:
- "done":
  { shuffle:
  - You found {pet}! Biscuit is wagging her tail for you. # speaker: Dog walker
  - Hooray! Biscuit says woof, that means "welcome home, {pet}!" # speaker: Dog walker
  }
- "go_home":
  Look, Biscuit, it's {pet}! Sniff, sniff. Okay, time for everybody to go home. # speaker: Dog walker
- else:
  { shuffle:
  - Hi! This is my dog Biscuit. She loves meeting new friends. # speaker: Dog walker
  - Biscuit stops to sniff every single tree. We walk very slowly! # speaker: Dog walker
  - Oh no, {pet} is lost? Biscuit has a great nose, but she's busy sniffing a bush. Try asking your friends! # speaker: Dog walker
  - Biscuit, sit! Good girl. Want to say hi, {leader}? She gives gentle kisses. # speaker: Dog walker
  }
}
-> END

=== stuck ===
// A hint on the walkie-talkie when the twins are stuck (src/services/hints.ts): one line per stage
{ stage:
- "find_clue1":
  { hint == "1":{cat} loves to sit on the little library box. Look there!|The library box is right by our house. Walk up to it and look on the ground.} # speaker: {parent2_name}
- "ask_friend1":
  { hint == "1":{friend1_name} sees everything from her front yard. Go say hi!|Cross our street and take the side road. {friend1_name} is on the left. Press Action to talk.} # speaker: {parent2_name}
- "find_clue2":
  { hint == "1":{cat} went up the street. Look for tiny paw prints!|Go up your street to the red car. The paw prints are in the mud next to it.} # speaker: {friend1_name}
- "ask_friend2":
  { hint == "1":Those paw prints go to {friend2_name}'s house. Maybe she saw {cat}!|{friend2_name} is up our street, near the circle at the end. Press Action to talk.} # speaker: {parent_name}
- "find_clue3":
  { hint == "1":The butterfly went to see the goats. So did {cat}!|Go through the gate behind your house. The gray fur is above the goat fence.} # speaker: {friend2_name}
- "ask_friend3":
  { hint == "1":{friend3_name} knows a lot about {cat}. Ask her!|Take the path by our house up to the court. Press Action by {friend3_name} to talk.} # speaker: {parent2_name}
- "find_pet":
  { hint == "1":{dog} has the best nose. Go home and follow her!|{dog} starts by your front door. Stay close, and she will lead you to the barn.} # speaker: {friend3_name}
- "go_home":
  { hint == "1":Did you find {cat}? Bring her home!|Walk to our front door with {cat}. Her breakfast is waiting!} # speaker: {parent2_name}
}
-> END
