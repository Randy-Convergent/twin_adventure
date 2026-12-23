// "Find Lilly" dialogue (the scenario where Lilly is lost; see src/services/scenarios.ts). Write in Inky (https://www.inklestudios.com/ink/) or any text editor.
//
// How the game uses this file:
//  - Each character or clue has a knot (=== name ===). Every scenario's file has the same knots:
//    intro, parent, parent2, friend1-3, clue1-3, seen_... (near misses, listed in scenarios.ts), a knot per pet (lilly, stormy, cubby; the lost
//    pet's knot is used once she is found), goat and horse (the pasture animals), reunion, home_end, and bike_ride and bike_ride_end (the family bike ride).
//    The game jumps to a knot when the twins talk to that character or pick up that clue.
//  - {stage} is the quest stage (src/services/quest.ts): intro, find_clue1, ask_friend1, ...,
//    find_pet, go_home, done.
//  - The game sets the variables below before every conversation.
//  - "# speaker: X" on a line shows X as the speaker. Use the variable names in braces for
//    names that live in content/family.json, so renaming someone is a one-line change.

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
VAR pet = "Lilly"
VAR guide = "Stormy"
// which hint this is when the twins are stuck: "1" a nudge, "2" exactly where to go
VAR hint = "1"
// which clue the twins follow first: "field" (clue 1, near home) or "street" (clue 2). Their friends
// answer differently, because the clue that comes next is a different one
VAR route = "field"
// set by the choice at the end of the opening talk, for the game to act on: "field" or "street"
VAR outcome = ""

=== intro ===
# speaker: {parent2_name}
{leader}! {other}! Come quick!
# speaker: {parent_name}
Somebody left the back gate open... and {dog} is gone!
# speaker: {other}
Oh no! Where could she be?
# speaker: {leader}
Don't worry, {dog}. We'll find you!
# speaker: {parent2_name}
She can't have gone far. Look around for clues, and ask your friends.
# speaker: {parent_name}
We'll stay here in case she comes back. Good luck, you two!
# speaker: {leader}
Where should we look first?
-> choice
= choice
+ [The field by our house]
  ~ outcome = "field"
  # speaker: {other}
  Good idea! She loves to run there.
+ [Up the street]
  ~ outcome = "street"
  # speaker: {other}
  Good idea! There is lots to sniff up there.
- -> END

=== parent ===
{ stage:
- "go_home":
  # speaker: {parent_name}
  You found her!! Bring her inside, quick!
- "done":
  { shuffle:
  - Best {dog}-finders in the whole neighborhood. # speaker: {parent_name}
  - The whole neighborhood is yours to explore. Just be home for dinner! # speaker: {parent_name}
  - Have you tried the trampoline yet? Or the bikes? # speaker: {parent_name}
  }
- else:
  { shuffle:
  - Keep looking! We'll call on the walkie-talkie if you get stuck. # speaker: {parent_name}
  - {dog} loves squirrels. And tennis balls. And squirrels. # speaker: {parent_name}
  - I'll keep the porch light on for her. # speaker: {parent_name}
  }
}
-> END

=== parent2 ===
{ stage:
- "go_home":
  # speaker: {parent2_name}
  There she is! Oh, {dog}, you muddy girl!
- "done":
  { shuffle:
  - I'm so proud of you two. # speaker: {parent2_name}
  - Go have an adventure, girls. Wave to the neighbors! # speaker: {parent2_name}
  - {pet} is curled up for a nap. What a day! # speaker: {parent2_name}
  }
- else:
  { shuffle:
  - Check under bushes. {dog} loves hiding spots. # speaker: {parent2_name}
  - Your friends see everything. Ask them! # speaker: {parent2_name}
  - Stay on the sidewalk and look both ways, girls. # speaker: {parent2_name}
  }
}
-> END

=== clue1 ===
# speaker: {leader}
Look! It's {dog}'s collar tag! It must have fallen off.
# speaker: {other}
She went this way. Let's ask {friend1_name} across the street. She sees everything from her front yard.
-> END

=== friend1 ===
{ stage:
- "ask_friend1":
  { route == "street":
    # speaker: {friend1_name}
    {friend2_name} just called me on the walkie-talkie. {dog} is on the run!
    # speaker: {leader}
    Did she come this way?
    # speaker: {friend1_name}
    YES! She zoomed past with a yellow ball in her mouth!
    # speaker: {friend1_name}
    She took the path by your house, up to the court!
  - else:
    # speaker: {friend1_name}
    Hi {leader}! Hi {other}! What's wrong?
    # speaker: {leader}
    {dog} ran away! Have you seen her?
    # speaker: {friend1_name}
    YES! A big golden dog zoomed past, chasing a squirrel!
    # speaker: {friend1_name}
    They ran up the street. Watch out, the grass is muddy!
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
  - When we find {dog}, can we all have a sleepover? # speaker: {friend1_name}
  - Did you know squirrels forget where they bury half their nuts? # speaker: {friend1_name}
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
Paw prints in the mud! Big ones!
# speaker: {leader}
They go up the street toward {friend2_name}'s house. Let's ask her!
-> END

=== friend2 ===
{ stage:
- "ask_friend2":
  { route == "street":
    # speaker: {friend2_name}
    Hey! Are you looking for {dog}? She was just here! She sniffed my bike and licked my nose.
    # speaker: {friend2_name}
    Then a squirrel ran by. They raced back to the field by your house!
    # speaker: {other}
    Back home? Silly {dog}! Let's go!
  - else:
    # speaker: {friend2_name}
    Hey! Are you looking for {dog}? She was just here!
    # speaker: {friend2_name}
    She sniffed my bike, then ran down the path to the court with something yellow in her mouth.
    # speaker: {other}
    Her tennis ball! She never goes anywhere without it.
    # speaker: {friend2_name}
    Then follow the ball!
  }
- "done":
  { shuffle:
  - {pet} is safe! Best day ever! # speaker: {friend2_name}
  - Have you been to the little library box? It has great books. # speaker: {friend2_name}
  }
  -> END
- else:
  { shuffle:
  - I'm practicing my cartwheels. Watch! ...okay, maybe later. # speaker: {friend2_name}
  - {dog} always tries to lick my face. It's so funny. # speaker: {friend2_name}
  - You two are the best searchers ever. # speaker: {friend2_name}
  }
}
-> END

=== clue3 ===
# speaker: {leader}
Her tennis ball! It's all slobbery.
# speaker: {other}
She must be close. {friend3_name} is shooting hoops at the court. Maybe she saw her!
-> END

=== friend3 ===
{ stage:
- "ask_friend3":
  # speaker: {friend3_name}
  {leader}! {other}! I heard barking down the trail, past the big field!
  # speaker: {cat}
  Mrrrow!
  # speaker: {other}
  {cat}?! What are you doing out here?
  # speaker: {friend3_name}
  I think {cat} knows where {dog} is. Follow {cat}!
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
  - I hope {dog} is okay! # speaker: {friend3_name}
  - {cat} is the fluffiest cat in the whole world. # speaker: {friend3_name}
  }
}
-> END

=== stormy ===
// Stormy waits at home, then leads the way to Lilly (stage find_pet)
{ stage:
- "find_pet":
  { shuffle:
  - Mrrp! ({cat} looks toward the bushes.) # speaker: {cat}
  - Mew. ({cat} flicks her tail at the bushes.) # speaker: {cat}
  }
- else:
  { shuffle:
  - Mrrp? ({cat} is watching the street for {dog}.) # speaker: {cat}
  - Mew. ({cat} misses her best friend.) # speaker: {cat}
  }
}
-> END

=== cubby ===
// Cubby, the family's other cat, naps by the house the whole time
{ shuffle:
- Prrrrr... ({cat2} purrs and rolls over for a belly rub.) # speaker: {cat2}
- Mrow? ({cat2} blinks slowly. That means "I love you" in cat.) # speaker: {cat2}
- ({cat2} is far too comfy to help look for {dog} right now.) # speaker: {cat2}
}
-> END

=== lilly ===
// Lilly, once the twins have found her (she is hidden until then)
{ stage:
- "go_home":
  { shuffle:
  - WOOF! ({dog} licks {leader}'s hand. Then {other}'s. Then {leader}'s again.) # speaker: {dog}
  - (happy wiggles) ({dog} is SO glad to see you two.) # speaker: {dog}
  }
- else:
  { shuffle:
  - Woof! ({dog} drops her slobbery tennis ball at your feet. Again?) # speaker: {dog}
  - Hrrrumph. ({dog} flops over for a tummy rub. She earned it.) # speaker: {dog}
  }
}
-> END

=== seen_clue1 ===
// Near misses (src/services/near-miss.ts): the twins see {dog}, and she dashes off
# speaker: {leader}
There's {dog}! She's digging a hole. Dirt is flying everywhere!
# speaker: {dog}
WOOF! (She sees you. She thinks it's a game, and off she runs!)
-> END

=== seen_clue2 ===
# speaker: {other}
Look! There's {dog}! She's rolling in the mud!
# speaker: {dog}
WOOF! (Shake, shake, SPLAT! {dog} zooms away!)
-> END

=== seen_clue3 ===
# speaker: {leader}
There she is, and she has her ball! Here, {dog}!
# speaker: {dog}
Woof? (A squirrel! Plop goes the ball, and off she runs.)
# speaker: {other}
Aww! We were so close!
-> END

=== seen_pet1 ===
# speaker: {dog}
Woof! Woof! ({dog} barks at a big round target. It does not bark back.)
# speaker: {leader}
Got you, {dog}! ...Oh no, there she goes again!
# speaker: {other}
She's running to the creek. Come on!
-> END

=== reunion ===
# speaker: {dog}
WOOF! WOOF!
# speaker: {leader}
{dog}!!! We found you!
# speaker: {other}
You silly girl. We were so worried!
# speaker: {dog}
(happy wiggles) (more happy wiggles)
# speaker: {leader}
Come on, {dog}. Let's go home!
-> END

=== home_end ===
# speaker: {parent2_name}
{dog}! You're home! And covered in mud...
# speaker: {parent_name}
Thank you, girls. You saved the day.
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
  - Meeeh! (The goat heard barking down the trail, past the field.) # speaker: Goat
  - Mehh! (The goat stares down the trail. Something golden went that way!) # speaker: Goat
  }
- "go_home":
  Meeeh! (The goat sniffs {dog} through the fence. {dog} sniffs back.) # speaker: Goat
- else:
  { shuffle:
  - Meeeh! (The goat saw a squirrel zoom by. And a big golden dog zoom after it!) # speaker: Goat
  - Mehh? (The goat chews some grass and thinks. Your friends might know more.) # speaker: Goat
  - Meh-eh-eh! (The goat would like a snack, please.) # speaker: Goat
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
  - Neigh! (The horse swishes its tail toward the trail.) # speaker: Horse
  - Hrrrm. (The horse's ears point down the trail. It hears a dog!) # speaker: Horse
  }
- "go_home":
  Nicker nicker. (The horse says hello to {dog}. {dog} wags back.) # speaker: Horse
- else:
  { shuffle:
  - Neigh! (The horse heard a dog barking somewhere. Keep looking!) # speaker: Horse
  - Pfffbbt. (The horse nuzzles the fence. It wants an apple, not questions.) # speaker: Horse
  - Nicker. (The horse thinks your friends saw where {dog} went.) # speaker: Horse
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
  { hint == "1":{dog} loves the field next to our house. She may have dropped something there!|Go through the gate by the little library box. Something shiny is in the field!} # speaker: {parent2_name}
- "ask_friend1":
  { hint == "1":{friend1_name} sees everything from her front yard. Go say hi!|Cross our street and take the side road. {friend1_name} is on the left. Press Action to talk.} # speaker: {parent2_name}
- "find_clue2":
  { hint == "1":{dog} ran up the street. Watch for muddy grass!|Go up your street to the red car. The paw prints are in the mud next to it.} # speaker: {friend1_name}
- "ask_friend2":
  { hint == "1":Those paw prints go to {friend2_name}'s house. Maybe she saw {dog}!|{friend2_name} is up our street, near the circle at the end. Press Action to talk.} # speaker: {parent_name}
- "find_clue3":
  { hint == "1":{dog} had her yellow ball! She took the path to the court.|Take the path next to your house, up to the court. Her ball is on the ground.} # speaker: {friend2_name}
- "ask_friend3":
  { hint == "1":{friend3_name} is playing at the court. Did she hear anything?|Take the path by our house up to the court. Press Action by {friend3_name} to talk.} # speaker: {parent2_name}
- "find_pet":
  { hint == "1":Stay close to {cat}! She knows where {dog} is.|{cat} stops and waits for you. Walk up to her, and she will lead you to the bushes.} # speaker: {friend3_name}
- "go_home":
  { hint == "1":Did you find {dog}? Bring her home!|Walk to our front door with {dog}. We can't wait to hug her!} # speaker: {parent2_name}
}
-> END
