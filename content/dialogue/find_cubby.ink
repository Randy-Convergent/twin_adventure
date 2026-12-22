// "Find Cubby" dialogue (the scenario where Cubby is lost; see src/services/scenarios.ts).
// Same knots and variables as find_lilly.ink; read the notes at the top of that file.
// The story: Cubby, the sleepiest cat, wandered off for a sunny nap under the playground's curly
// slide. Clues: the toy mouse, the feather toy, a ball of yarn. Stormy leads the way at the end.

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
VAR pet = "Cubby"
VAR guide = "Stormy"
// which hint this is when the twins are stuck: "1" a nudge, "2" exactly where to go
VAR hint = "1"
// which clue the twins follow first: "field" (clue 1, near home) or "street" (clue 2). Their friends
// answer differently, because the clue that comes next is a different one
VAR route = "field"
// set by the choice at the end of the opening talk, for the game to act on: "field" or "street"
VAR outcome = ""

=== intro ===
# speaker: {parent_name}
{leader}! {other}! Has anyone seen {cat2}?
# speaker: {parent2_name}
{cat2} always naps right by the front door... but the spot is empty!
# speaker: {other}
But {cat2} never goes anywhere. {cat2} is too sleepy!
# speaker: {leader}
Then {cat2} can't be far. We'll find {cat2}!
# speaker: {parent_name}
Maybe {cat2} went looking for a sunnier nap spot. Look for clues, and ask your friends.
# speaker: {parent2_name}
We'll stay here in case {cat2} comes back. Good luck, you two!
# speaker: {leader}
Where should we look first?
-> choice
= choice
+ [The field by our house]
  ~ outcome = "field"
  # speaker: {other}
  Good idea! It's nice and sunny there.
+ [Up the street]
  ~ outcome = "street"
  # speaker: {other}
  Good idea! Somebody may have seen her walk by.
- -> END

=== parent ===
{ stage:
- "go_home":
  # speaker: {parent_name}
  You found {cat2}!! Was the nap worth it, buddy?
- "done":
  { shuffle:
  - Best cat-finders in the whole neighborhood. # speaker: {parent_name}
  - The whole neighborhood is yours to explore. Just be home for dinner! # speaker: {parent_name}
  - Have you tried the trampoline yet? Or the bikes? # speaker: {parent_name}
  }
- else:
  { shuffle:
  - Keep looking! We'll call on the walkie-talkie if you get stuck. # speaker: {parent_name}
  - {cat2} loves sunshine more than anything. Except maybe naps. # speaker: {parent_name}
  - I'll keep the porch light on for {cat2}. # speaker: {parent_name}
  }
}
-> END

=== parent2 ===
{ stage:
- "go_home":
  # speaker: {parent2_name}
  There you are, {cat2}! Still sleepy, I see.
- "done":
  { shuffle:
  - I'm so proud of you two. # speaker: {parent2_name}
  - Go have an adventure, girls. Wave to the neighbors! # speaker: {parent2_name}
  - {pet} is curled up for a nap. What a day! # speaker: {parent2_name}
  }
- else:
  { shuffle:
  - Look for warm, sunny spots. That's where {cat2} likes to nap. # speaker: {parent2_name}
  - Your friends see everything. Ask them! # speaker: {parent2_name}
  - Stay on the sidewalk and look both ways, girls. # speaker: {parent2_name}
  }
}
-> END

=== clue1 ===
# speaker: {leader}
Look! {cat2}'s toy mouse! It still squeaks.
# speaker: {other}
{cat2} never leaves this behind. Let's ask {friend1_name}. She sees everything from her front yard.
-> END

=== friend1 ===
{ stage:
- "ask_friend1":
  { route == "street":
    # speaker: {friend1_name}
    {friend2_name} just called me on the walkie-talkie. {cat2} is on the run! {cat2}?!
    # speaker: {leader}
    We know! Did she come this way?
    # speaker: {friend1_name}
    YES! She was rolling a ball of yarn. She took the path by your house, up to the court!
  - else:
    # speaker: {friend1_name}
    Hi {leader}! Hi {other}! What's wrong?
    # speaker: {leader}
    {cat2} is missing! Have you seen a stripy brown cat?
    # speaker: {friend1_name}
    YES! A stripy cat walked by with a feather toy, really slowly.
    # speaker: {friend1_name}
    It kept stopping to roll around in every sunny spot!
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
  - Did you know a cat can squeeze through any gap its head fits through? # speaker: {friend1_name}
  - {cat2} once fell asleep on my porch swing! # speaker: {friend1_name}
  - Go go go, you two! # speaker: {friend1_name}
  }
  -> END
}
= choice
+ [Thanks, {friend1_name}!]
  # speaker: {friend1_name}
  Good luck! Tell me when you find {cat2}!
+ [Want to help us look?]
  # speaker: {friend1_name}
  I have to stay home, but I'll keep watch from here!
- -> END

=== clue2 ===
# speaker: {other}
A feather toy, with a little bell on it!
# speaker: {leader}
It's {cat2}'s! {friend2_name}'s house is up the street. Let's ask her!
-> END

=== friend2 ===
{ stage:
- "ask_friend2":
  { route == "street":
    # speaker: {friend2_name}
    A stripy brown cat? Yes! {cat2} rolled around on my driveway!
    # speaker: {friend2_name}
    Then she walked back to the sunny field by your house. She had her toy mouse with her.
    # speaker: {other}
    We walked right past her? Let's go back!
  - else:
    # speaker: {friend2_name}
    A stripy brown cat? Yes! {cat2} was batting a ball of yarn down the sidewalk!
    # speaker: {other}
    {cat2} loves yarn. Even more than naps. Almost.
    # speaker: {friend2_name}
    Then follow the yarn!
  }
- "done":
  { shuffle:
  - {pet} is safe! Best day ever! # speaker: {friend2_name}
  - Have you been to the little library box? It has great books. # speaker: {friend2_name}
  }
  -> END
- else:
  { shuffle:
  - Watch my cartwheel! ...okay, after we find {cat2}. # speaker: {friend2_name}
  - {cat2} is the snuggliest cat. Like a warm loaf of bread. # speaker: {friend2_name}
  - You two are the best searchers ever. # speaker: {friend2_name}
  }
}
-> END

=== clue3 ===
# speaker: {leader}
A ball of yarn, all unraveled!
# speaker: {other}
{cat2} was here. {friend3_name} is at the court. Maybe she saw which way {cat2} went!
-> END

=== friend3 ===
{ stage:
- "ask_friend3":
  # speaker: {friend3_name}
  {cat2}? I drew {cat2} yesterday, curled up like a cinnamon roll!
  # speaker: {friend3_name}
  {cat2}'s favorite sunny spot is under the curly slide at the playground. It's warm all day.
  # speaker: {cat}
  Mrrrow!
  # speaker: {other}
  {cat}?! Did you come to help us find {cat2}?
  # speaker: {friend3_name}
  {cat} knows the way. Follow {cat}!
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
  - I hope {cat2} is okay! # speaker: {friend3_name}
  - {cat} is the fluffiest cat in the whole world. # speaker: {friend3_name}
  }
}
-> END

=== lilly ===
// Lilly waits at home the whole time
{ shuffle:
- Woof! ({dog} wags her tail so hard her whole body wiggles.) # speaker: {dog}
- Woof? ({dog} sniffs {cat2}'s empty nap spot.) # speaker: {dog}
}
-> END

=== stormy ===
// Stormy waits at home, then leads the way to Cubby (stage find_pet)
{ stage:
- "find_pet":
  { shuffle:
  - Mrrp! ({cat} looks down the street toward the playground.) # speaker: {cat}
  - Mew. ({cat} flicks her tail and trots ahead.) # speaker: {cat}
  }
- else:
  { shuffle:
  - Mrrp? ({cat} is sitting in {cat2}'s nap spot.) # speaker: {cat}
  - Mew. ({cat} misses {cat2}.) # speaker: {cat}
  }
}
-> END

=== cubby ===
// Cubby, once the twins have found her (she is hidden until then)
{ stage:
- "go_home":
  { shuffle:
  - Mrrrow? ({cat2} yawns. She doesn't know what all the fuss was about.) # speaker: {cat2}
  - Prrrrr. ({cat2} stretches. Best. Nap. Ever.) # speaker: {cat2}
  }
- else:
  { shuffle:
  - Prrrrr... ({cat2} is back in her nap spot, sleepy and happy.) # speaker: {cat2}
  - Mew. ({cat2} blinks slowly at {leader} and {other}. That means "I love you" in cat.) # speaker: {cat2}
  }
}
-> END

=== seen_clue1 ===
// Near misses (src/services/near-miss.ts): the twins see {cat2}, and she dashes off
# speaker: {leader}
Look! {cat2} is taking a nap with her toy mouse.
# speaker: {cat2}
Zzz... (SQUEAK! She rolls on the mouse, jumps up and runs away!)
# speaker: {other}
Wait. {cat2} can RUN?
-> END

=== seen_clue2 ===
# speaker: {leader}
It's {cat2}! She's asleep on her feather toy.
# speaker: {cat2}
Zzz... (Jingle! She rolls on the bell, jumps up and runs away!)
# speaker: {other}
Wait. {cat2} can RUN?
-> END

=== seen_clue3 ===
# speaker: {other}
{cat2} is all wrapped up in yarn! She looks like a meatball in spaghetti.
# speaker: {leader}
Hold still, {cat2}. We'll help you!
# speaker: {cat2}
Mrrow! (Wiggle, wiggle, POP! She's free, and off she goes!)
-> END

=== seen_pet1 ===
# speaker: {other}
There! {cat2} found a sunny spot for a nap.
# speaker: {cat2}
Mrow? (A cloud hides the sun. {cat2} gets up to find a better spot.)
# speaker: {leader}
She's going the same way as {cat}. Keep going!
-> END

=== seen_pet2 ===
# speaker: {leader}
She's asleep again! Tiptoe... tiptoe...
# speaker: {cat2}
Ah... ah... ACHOO! (She sneezes so hard that she wakes herself up!)
# speaker: {other}
There she goes, to the playground! We almost had her!
-> END

=== reunion ===
# speaker: {cat2}
Prrrrrrrr... ({cat2} stretches and yawns a big yawn.)
# speaker: {leader}
{cat2}!!! You found the sunniest spot of all!
# speaker: {other}
You silly, sleepy cat. We ran all over for you!
# speaker: {cat}
Mrrp! ({cat} bumps noses with {cat2}.)
# speaker: {leader}
Come on, {cat2}. It's a long way home. We can open the map and double-tap our house!
-> END

=== home_end ===
# speaker: {parent_name}
{cat2}! Back in the favorite nap spot.
# speaker: {parent2_name}
Thank you, girls. You found our sleepiest cat.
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
  - Meeeh! (The goat yawns. Somebody else is taking a nap in the sun, too.) # speaker: Goat
  - Mehh! (The goat heard the playground swings creak. Hmm!) # speaker: Goat
  }
- "go_home":
  Meeeh! ({cat2} is still too sleepy to say hi to the goat.) # speaker: Goat
- else:
  { shuffle:
  - Meeeh. (The goat has not seen any cats today. Only grass. Yummy grass.) # speaker: Goat
  - Mehh? (The goat found a feather once. It ate it.) # speaker: Goat
  - Meh-eh-eh! (The goat thinks {cat2} is napping somewhere sunny.) # speaker: Goat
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
  - Neigh! (The horse looks toward the playground. Sunny spot over there!) # speaker: Horse
  - Hrrrm. (The horse is napping standing up. {cat2} would approve.) # speaker: Horse
  }
- "go_home":
  Nicker. (The horse and {cat2} both look very sleepy.) # speaker: Horse
- else:
  { shuffle:
  - Neigh! (The horse naps standing up. Somebody else loves a sunny nap, too...) # speaker: Horse
  - Pfffbbt. (The horse would like a carrot, please.) # speaker: Horse
  - Nicker. (The horse thinks you should follow the toys.) # speaker: Horse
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
  { hint == "1":{cat2} likes the sunny field next to our house. Maybe her toy is there!|Go through the gate by the little library box. Look for a toy mouse in the field!} # speaker: {parent2_name}
- "ask_friend1":
  { hint == "1":{friend1_name} sees everything from her front yard. Go say hi!|Cross our street and take the side road. {friend1_name} is on the left. Press Action to talk.} # speaker: {parent2_name}
- "find_clue2":
  { hint == "1":{cat2} had a feather toy. Maybe it fell on the ground!|Go up your street to the red car. Look for a feather on the ground next to it.} # speaker: {friend1_name}
- "ask_friend2":
  { hint == "1":{friend2_name} lives up the street. Maybe she saw {cat2}!|{friend2_name} is up our street, near the circle at the end. Press Action to talk.} # speaker: {parent_name}
- "find_clue3":
  { hint == "1":{cat2} was playing with yarn. Look for the yarn!|Take the path next to your house, up to the court. The yarn is on the ground.} # speaker: {friend2_name}
- "ask_friend3":
  { hint == "1":{friend3_name} is at the court. Did she see {cat2}?|Take the path by our house up to the court. Press Action by {friend3_name} to talk.} # speaker: {parent2_name}
- "find_pet":
  { hint == "1":Stay close to {cat}! She knows where {cat2} is.|{cat} stops and waits for you. Walk up to her, and she will lead you to the playground.} # speaker: {friend3_name}
- "go_home":
  { hint == "1":Did you find {cat2}? Bring her home!|Walk to our front door with {cat2}. It's a long way, so you can use the map!} # speaker: {parent2_name}
}
-> END
