// Side quests: one quest per minigame, each offered by someone once the lost pet is home.
// The quests themselves are data in src/services/quests.ts; this file is what people say.
//
// Knot names (the game looks them up by name):
//   q_<quest>_offer    the person offering the quest asks for help
//   q_<quest>_<step>   said when that step is done (talking to someone, picking something up,
//                      or getting somewhere)
//   q_<quest>_locked   a hint, when the twins try the minigame before its quest is done
//   q_<quest>_stuck    a hint on the walkie-talkie when the twins are stuck, one line per step
//                      (src/services/hints.ts)
// The game sets the variables below before every conversation, as in the find_<pet>.ink files.

VAR stage = "intro"
VAR leader = "Amelia"
VAR other = "Madison"
VAR parent_name = "Dad"
VAR parent2_name = "Mom"
VAR friend1_name = "Ellie"
VAR friend2_name = "Marge"
VAR friend3_name = "Olivia"
VAR pet = "Lilly"
VAR cat = "Stormy"
VAR cat2 = "Cubby"
// set by a choice, for the game to act on once the talk ends (Dad's golf invite: "course" or
// "topgolf"; the bird chase: "cubby" or "bird"; Mom's pancakes: "stack"; strawberry tag: "tag";
// Stormy's cat tree: "climb")
VAR outcome = ""
// for the "stuck" hints: the step the quest is on, which hint this is ("1" a nudge, "2" exactly
// where to go), and the id of the person who has a quest to offer (parent, parent2, friend1...)
VAR step = ""
VAR hint = "1"
VAR giver = ""
// what the world looks like, so nobody talks about a pretty day at night: sky is "day" or "night",
// snow and lights (the Christmas lights and decorations) are "yes" or "no"
VAR sky = "day"
VAR snow = "no"
VAR lights = "no"
// is Lobb Golf open? Dad's golf invite takes the twins there, or says what he still needs
VAR topgolf = "no"

// ---------------------------------------------------------------- the little library
=== q_library_offer ===
# speaker: {friend2_name}
I finished my library book! It was about a dragon who loves pancakes.
# speaker: {friend2_name}
Can you put it back in the little library box for me? Then you can pick a book too!
# speaker: {leader}
Sure! We'll take it there.
-> END

=== q_library_return_book ===
# speaker: {leader}
There! {friend2_name}'s book is back on the shelf.
# speaker: {other}
Look at all these books! Let's pick one to read.
-> END

=== q_library_stuck ===
{ step:
- "return_book":
  { hint == "1":Did you put my book back yet? The box looks like a tiny house!|The little library box is right next to your house. Walk up to it with my book.} # speaker: {friend2_name}
}
-> END

=== q_library_locked ===
{ stage == "done":
  # speaker: {leader}
  The little library is full of books. Maybe {friend2_name} has one to bring back?
- else:
  # speaker: {leader}
  Books later! First we have to find {pet}.
}
-> END

// ---------------------------------------------------------------- the snowball fight (only while there is snow)
// Mom and Dad say this together: right after the Christmas ending, or when the twins talk to one of them.
=== q_snowball_offer ===
# speaker: {parent2_name}
Look at all this snow! Who wants a snowball fight?
# speaker: {parent_name}
{friend3_name} built a snow fort, and everyone is coming to play!
# speaker: {parent2_name}
But first, warm hands! I left a bag of mittens by {friend1_name}'s house. Can you find it?
# speaker: {leader}
Mittens first, then snowballs. Let's go!
-> END

=== q_snowball_find_mittens ===
# speaker: {other}
Fuzzy mittens! There is a pair for everyone.
# speaker: {leader}
To the snow fort! It's in the big open snow behind the houses.
-> END

=== q_snowball_to_fort ===
# speaker: {friend3_name}
Warm hands, everyone? Good! It's you two against all of us!
# speaker: {leader}
We'll give them all snowy hats!
# speaker: {other}
And we duck when a snowball comes back. Press Action here to play!
-> END

=== q_snowball_stuck ===
{ step:
- "find_mittens":
  { hint == "1":Brr! Did you find the mittens? I left them by {friend1_name}'s house.|Cross the street to {friend1_name}'s house. The mittens are in the front yard, by a bush.} # speaker: {parent2_name}
- "to_fort":
  { hint == "1":You have the mittens! Come to my snow fort.|My snow fort has a red flag. It's past the basketball court, on the way to the creek.} # speaker: {friend3_name}
}
-> END

=== q_snowball_locked ===
{ stage == "done":
  # speaker: {leader}
  What a great snow fort! But we need warm mittens first. Let's ask {parent2_name} and {parent_name}!
- else:
  # speaker: {leader}
  A snow fort! We can play here later. First we have to find {pet}.
}
-> END

// ---------------------------------------------------------------- basketball
=== q_hoops_offer ===
# speaker: {friend3_name}
Oh no, my basketball rolled away! It bounced all the way down the street.
# speaker: {friend3_name}
I think it went toward the playground. Can you find it? Then we can shoot hoops!
# speaker: {other}
We're on it!
-> END

=== q_hoops_find_ball ===
# speaker: {leader}
Found it! It was hiding in the bark chips.
# speaker: {other}
Let's bring it back to {friend3_name}.
-> END

=== q_hoops_give_ball ===
# speaker: {friend3_name}
My ball! Thank you, thank you!
# speaker: {friend3_name}
The court is all yours. Stand on it and press Action to shoot. Bet you can't beat me!
-> END

=== q_hoops_stuck ===
{ step:
- "find_ball":
  { hint == "1":My ball rolled toward the playground. That's far down the street!|Open the map and double-tap the playground to zip there. Then look behind the slide.} # speaker: {friend3_name}
- "give_ball":
  { hint == "1":Did you find the ball? {friend3_name} will be so happy!|Take the path by our house up to the court. Press Action by {friend3_name} to give it back.} # speaker: {parent2_name}
}
-> END

=== q_hoops_locked ===
{ stage == "done":
  # speaker: {leader}
  We need a basketball. Maybe {friend3_name} knows where one is?
- else:
  # speaker: {leader}
  No time for hoops! We have to find {pet} first.
}
-> END

// ---------------------------------------------------------------- archery
=== q_archery_offer ===
# speaker: {parent_name}
I set up an archery target in the big field. Suction-cup arrows, nice and safe.
# speaker: {parent_name}
But I left the arrows by the barn. Can you two find them and take them to the target?
# speaker: {leader}
Yes! Archery!
-> END

=== q_archery_find_arrows ===
# speaker: {other}
Here are the arrows! Red, blue and yellow.
# speaker: {leader}
Now to the target in the field.
-> END

=== q_archery_to_target ===
# speaker: {leader}
The arrows are here! Stand by the target and press Action to shoot.
# speaker: {other}
Aim for the middle!
-> END

=== q_archery_stuck ===
{ step:
- "find_arrows":
  { hint == "1":I left the arrows by the barn. It's next to the goats.|Walk past the goats to the white barn. The arrows are on the ground, left of it.} # speaker: {parent_name}
- "to_target":
  { hint == "1":The target is in the big field, past the court.|Go to the basketball court and keep going up. Walk right up to the round target.} # speaker: {parent_name}
}
-> END

=== q_archery_locked ===
{ stage == "done":
  # speaker: {leader}
  A target, but no arrows. Maybe {parent_name} knows where they are?
- else:
  # speaker: {leader}
  Arrows later! First we have to find {pet}.
}
-> END

// ---------------------------------------------------------------- the trampoline
=== q_trampoline_offer ===
# speaker: {friend1_name}
Guess what? Our neighbors said we can use their trampoline!
# speaker: {friend1_name}
But you have to ask a grown-up first. Go ask your mom!
-> END

=== q_trampoline_ask_mom ===
# speaker: {leader}
{parent2_name}, can we jump on the neighbors' trampoline?
# speaker: {parent2_name}
Yes, you may! Take turns, and bounce in the middle.
# speaker: {other}
Yay! Let's go!
-> END

=== q_trampoline_go_bounce ===
# speaker: {leader}
Here it is! Hop on and press Jump. Press it again at the bottom to go higher!
-> END

=== q_trampoline_stuck ===
{ step:
- "ask_mom":
  { hint == "1":Did you ask your mom about the trampoline yet?|Your mom is by your front door. Press Action next to her to ask.} # speaker: {friend1_name}
- "go_bounce":
  { hint == "1":The trampoline is in our neighbors' backyard, right next door.|Go behind the house next door. Open the gate and walk onto the big blue circle!} # speaker: {parent2_name}
}
-> END

=== q_trampoline_locked ===
{ stage == "done":
  # speaker: {leader}
  We should ask first. {friend1_name} was talking about this trampoline.
- else:
  # speaker: {leader}
  Bouncing later! First we have to find {pet}.
}
-> END

// ---------------------------------------------------------------- bikes
=== q_bikes_offer ===
# speaker: {parent2_name}
Want to go for a bike ride? Helmets first, girls!
# speaker: {parent2_name}
I think you left them in the field by our house. Find them, then hop on your bikes.
# speaker: {leader}
Okay!
-> END

=== q_bikes_find_helmets ===
# speaker: {other}
Our helmets! Pink for you, and mint for me.
# speaker: {leader}
Click! Now let's go to our bikes.
-> END

=== q_bikes_to_bikes ===
# speaker: {leader}
Helmets on! Press Action by a bike to hop on, and again to hop off.
-> END

=== q_bikes_stuck ===
{ step:
- "find_helmets":
  { hint == "1":I think you left your helmets in the field next to our house.|Go through the gate by the little library box. The helmets are in the field!} # speaker: {parent2_name}
- "to_bikes":
  { hint == "1":Your bikes are parked at our house.|Look next to our garage. Walk right up to your bikes.} # speaker: {parent_name}
}
-> END

=== q_bikes_locked ===
{ stage == "done":
  # speaker: {leader}
  We can't ride without our helmets. Let's ask {parent2_name} where they are.
- else:
  # speaker: {leader}
  Bikes later! First we have to find {pet}.
}
-> END

// ---------------------------------------------------------------- fishing at the creek
=== q_fishing_offer ===
# speaker: {friend3_name}
You won't believe this. I saw a fish in the creek, and he had a mustache!
# speaker: {friend3_name}
I left my fishing pole on the trail in the big field. Can you find it and go look for him?
# speaker: {other}
A fish with a mustache? I have to see this!
-> END

=== q_fishing_find_pole ===
# speaker: {leader}
Here's the pole! It has no hook, just a cracker on a string.
# speaker: {other}
Good! The fish get a snack, and then they swim home. Let's go to the creek!
-> END

=== q_fishing_to_creek ===
# speaker: {leader}
This is the spot! Press Action by the sign to fish.
# speaker: {other}
Drop the cracker in. A fish will hold on for a ride, say hi, and splash back home!
-> END

=== q_fishing_stuck ===
{ step:
- "find_pole":
  { hint == "1":I left my fishing pole on the dirt trail in the big field.|Go up past the round target to the dirt trail. The pole is right on the trail.} # speaker: {friend3_name}
- "to_creek":
  { hint == "1":The creek runs along the big field. Listen for the water!|Find the round target, then walk to the water. Look for a sign with a fish on it.} # speaker: {parent_name}
}
-> END

=== q_fishing_locked ===
{ stage == "done":
  # speaker: {leader}
  A fishing spot! We need a pole. Maybe {friend3_name} has one?
- else:
  # speaker: {leader}
  Fishing later! First we have to find {pet}.
}
-> END

// ---------------------------------------------------------------- horse riding
=== q_horses_offer ===
# speaker: {parent_name}
The horses in the field are so friendly. Do you want to ride one?
# speaker: {parent_name}
Bring them an apple to say hello first. There's an apple tree by the pasture.
# speaker: {other}
An apple for the horses! Let's go!
-> END

=== q_horses_find_apple ===
# speaker: {leader}
A big red apple! The horses will love it.
-> END

=== q_horses_to_pasture ===
# speaker: {other}
Crunch, crunch! The horses love their apple.
# speaker: {leader}
Now they know us. Go in through the gate, stand by a horse and press Action to ride!
-> END

=== q_horses_stuck ===
{ step:
- "find_apple":
  { hint == "1":Horses love apples! Look near their field.|Go through the gate behind our house. The apple is on the ground above the horse fence.} # speaker: {parent_name}
- "to_pasture":
  { hint == "1":The horses are hungry! Bring them the apple.|Walk up to the fence by the horses and goats. They will come see you!} # speaker: {parent_name}
}
-> END

=== q_horses_locked ===
{ stage == "done":
  # speaker: {leader}
  We should say hello to the horses first. {parent_name} knows them well.
- else:
  # speaker: {leader}
  Horses later! First we have to find {pet}.
}
-> END

// ---------------------------------------------------------------- golf with Dad
=== q_golf_offer ===
# speaker: {parent_name}
I was practicing my golf swing, and now my three lucky golf balls are gone!
# speaker: {parent_name}
One is in the front yard, one flew into the big field, and one bounced over by the playground.
# speaker: {parent_name}
Find all three, and I'll take you golfing. A round on a real golf course!
# speaker: {leader}
Golfing with {parent_name}? We'll find them!
-> END

=== q_golf_find_ball1 ===
# speaker: {leader}
Here's one, right in the front yard! Two more to go.
-> END

=== q_golf_find_ball2 ===
# speaker: {other}
Found another one in the field! Wow, {parent_name} hit it far.
-> END

=== q_golf_find_ball3 ===
# speaker: {leader}
That's all three! Let's take them back to {parent_name}.
-> END

=== q_golf_give_balls ===
# speaker: {parent_name}
My lucky golf balls! Thank you, golfers.
# speaker: {parent_name}
Grab your clubs. Talk to me any time and we'll go play the course!
-> END

=== q_golf_stuck ===
{ step:
- "find_ball1":
  { hint == "1":One golf ball didn't go far. Look near home!|Look on the ground by the little library box. The ball is small and white.} # speaker: {parent_name}
- "find_ball2":
  { hint == "1":I hit one ball into the big field. Wow, it went far!|Go to the archery target in the big field. The ball is on the ground near it.} # speaker: {parent_name}
- "find_ball3":
  { hint == "1":The last ball bounced all the way to the playground!|Open the map and double-tap the woods left of the playground. The ball is on the ground.} # speaker: {parent_name}
- "give_balls":
  { hint == "1":You found them all! {parent_name} will be so happy.|{parent_name} is in front of our house. Press Action next to him to give them back.} # speaker: {parent2_name}
}
-> END

=== q_golf_locked ===
{ stage == "done":
  # speaker: {parent_name}
  Did you find my three lucky golf balls yet? Then we can go golfing!
- else:
  # speaker: {leader}
  Golf later! First we have to find {pet}.
}
-> END

=== q_golf_invite ===
~ outcome = ""
# speaker: {parent_name}
{ snow == "yes":It never snows at Wildwood!|{ sky == "night":I'm never too sleepy for golf!|Want to go golfing?}} Where should we go?
+ [The golf course]
  ~ outcome = "course"
  # speaker: {parent_name}
  Nine holes at Wildwood, and watch out for the creeks! Stop whenever you like. I'll keep your scorecard.
+ [Lobb Golf]
  { topgolf == "yes":
    ~ outcome = "topgolf"
    # speaker: {parent_name}
    To the glowing targets! Far ones are worth more. Steer, then press once to aim and once to swing.
  - else:
    -> q_topgolf_locked
  }
+ [Maybe later]
  # speaker: {parent_name}
  Okay! Just ask when you want to play.
- -> END

// ---------------------------------------------------------------- a night out at Lobb Golf
=== q_topgolf_offer ===
# speaker: {parent_name}
You two are getting so good at golf. I want to take you somewhere special. It's called Lobb Golf!
# speaker: {parent_name}
You hit balls from way up high at giant targets. They glow in the dark!
# speaker: {other}
In the dark? Can we go tonight?
# speaker: {parent_name}
First I need my golf glove. I showed {friend2_name} my swing, and I left it by her house. Can you find it?
-> END

=== q_topgolf_find_glove ===
# speaker: {other}
Here's {parent_name}'s glove! It's way too big for me.
# speaker: {leader}
We'll be out late. We should ask {parent2_name} first!
-> END

=== q_topgolf_ask_mom ===
# speaker: {leader}
{parent2_name}, can we stay up late? {parent_name} wants to take us to Lobb Golf!
# speaker: {parent2_name}
A night out with {parent_name}? That sounds so fun. Yes, you can!
# speaker: {parent2_name}
Go tell him. And eat some nachos for me!
-> END

=== q_topgolf_tell_dad ===
# speaker: {other}
{parent2_name} said yes! And here's your glove.
# speaker: {parent_name}
Hooray! Talk to me any time and pick Lobb Golf. Let's go hit those targets!
-> END

=== q_topgolf_stuck ===
{ step:
- "find_glove":
  { hint == "1":Did you find my glove yet? I left it by {friend2_name}'s house.|{friend2_name}'s house is up the street. My glove is white, and it's on the ground near her.} # speaker: {parent_name}
- "ask_mom":
  { hint == "1":You need a yes to stay up late. Who should you ask?|{parent2_name} is in front of our house. Press Action next to her to ask.} # speaker: {parent_name}
- "tell_dad":
  { hint == "1":I said yes! Go tell {parent_name} the good news.|{parent_name} is in front of our house, right by me. Press Action next to him.} # speaker: {parent2_name}
}
-> END

=== q_topgolf_locked ===
{ stage == "done":
  # speaker: {parent_name}
  Soon! Bring me my golf glove, and get a yes from {parent2_name} to stay up late.
- else:
  # speaker: {leader}
  Lobb Golf later! First we have to find {pet}.
}
-> END

// ---------------------------------------------------------------- Cubby and the bird
=== q_bird_offer ===
# speaker: {friend2_name}
Guess what I saw! A little blue bird visits {cat2} every day. They play chase, and the bird always wins.
# speaker: {friend2_name}
It dropped a blue feather down by the creek. Can you find it and show it to {cat2}?
# speaker: {leader}
A blue feather? Let's go look!
-> END

=== q_bird_find_feather ===
# speaker: {other}
Here it is! It's so soft and so blue.
# speaker: {leader}
Let's show it to {cat2}. She naps by our front door.
-> END

=== q_bird_show_cubby ===
# speaker: {cat2}
Mrrp? (Sniff, sniff. {cat2}'s tail goes swish, swish.)
# speaker: {other}
Look! The little blue bird came back to play!
# speaker: {leader}
{cat2} looks sleepy. I bet she dreams about flying. Press Action next to her to join the chase!
-> END

=== q_bird_stuck ===
{ step:
- "find_feather":
  { hint == "1":I saw the blue feather by the creek. Listen for the water!|Go past the archery target, up to the creek. The feather is on the ground by the water.} # speaker: {friend2_name}
- "show_cubby":
  { hint == "1":Did you show {cat2} the feather yet? She will love it!|{cat2} is right in front of our front door. Walk right up to her.} # speaker: {parent2_name}
}
-> END

=== q_bird_locked ===
{ stage == "done":
  # speaker: {cat2}
  Prrrrr... ({cat2} is watching for something in the sky. Maybe {friend2_name} knows what it is.)
- else:
  # speaker: {leader}
  Playtime later! First we have to find {pet}.
}
-> END

=== q_bird_invite ===
~ outcome = ""
# speaker: {cat2}
Mrrow... ({cat2} dozes off. In her dream, she can fly! Who do you want to be?)
+ [Be {cat2}]
  ~ outcome = "cubby"
  # speaker: {leader}
  Follow that bird! Tap or press Action to flap.
+ [Be the bird]
  ~ outcome = "bird"
  # speaker: {leader}
  Tweet, tweet! Tap or press Action to flap.
+ [Just pet {cat2}]
  # speaker: {cat2}
  Prrrrr... ({cat2} rolls over for a belly rub.)
- -> END

// ---------------------------------------------------------------- the floor is lava
=== q_lava_offer ===
# speaker: {friend1_name}
I have the best game for the playground! It's called The Floor Is Lava.
# speaker: {friend1_name}
We need my stopwatch to play. I think it fell out of my pocket when we were bouncing.
# speaker: {leader}
We'll look by the trampoline!
-> END

=== q_lava_find_watch ===
# speaker: {other}
Tick, tick, tick! Here it is, on the ground.
# speaker: {leader}
Let's take it to the playground. It's far down the street, so we can use the map!
-> END

=== q_lava_to_playground ===
# speaker: {leader}
Ready? The floor is lava! Don't touch the ground!
# speaker: {other}
Bark chips sink, and tires go up and down. Posts and tables are safe.
# speaker: {leader}
Press Action here to play. Race you to the slide!
-> END

=== q_lava_stuck ===
{ step:
- "find_watch":
  { hint == "1":My stopwatch fell out while we were bouncing. Look near the trampoline!|Go behind the house next door and open the gate. It's on the ground, left of the little tree.} # speaker: {friend1_name}
- "to_playground":
  { hint == "1":You found my stopwatch! Now take it to the playground.|Open the map and double-tap the playground to zip there. Then walk up to the slide!} # speaker: {friend1_name}
}
-> END

=== q_lava_locked ===
{ stage == "done":
  # speaker: {leader}
  This would be a great place for a hopping game. Maybe {friend1_name} knows one!
- else:
  # speaker: {leader}
  Playtime later! First we have to find {pet}.
}
-> END

// ---------------------------------------------------------------- the drone photo hunt
=== q_drone_offer ===
# speaker: {parent_name}
I got my drone working! It can take pictures of our whole neighborhood from way up high.
# speaker: {parent_name}
I made a list of photos to take. Then the wind blew it off the back deck and into the big field!
# speaker: {other}
We'll catch it! Can we fly the drone too?
# speaker: {parent_name}
Find my list, and you two are the pilots.
-> END

=== q_drone_find_list ===
# speaker: {leader}
Got it! "Our house. The creek. A red car." This will be fun!
# speaker: {other}
The drone is on the back deck, behind our house. Let's fly!
-> END

=== q_drone_to_deck ===
# speaker: {leader}
Here's the drone! Press Action on the deck to send it up.
# speaker: {other}
Fly over something on the list, put it in the box, and snap! The middle of the box is best.
-> END

=== q_drone_stuck ===
{ step:
- "find_list":
  { hint == "1":The wind blew my photo list into the big field behind our house.|Go up past our back yard. The list is white paper on the ground, near {friend3_name}.} # speaker: {parent_name}
- "to_deck":
  { hint == "1":You found my list! The drone is on the back deck.|Open the gate at the top of our back yard. The deck is right behind the house.} # speaker: {parent_name}
}
-> END

=== q_drone_locked ===
{ stage == "done":
  # speaker: {leader}
  That's {parent_name}'s drone! Let's ask if we can fly it.
- else:
  # speaker: {leader}
  A drone! We can fly it later. First we have to find {pet}.
}
-> END

// ---------------------------------------------------------------- Mom's pancake stack
=== q_pancakes_offer ===
# speaker: {parent2_name}
{ sky == "night":Let's have breakfast for dinner!|{ snow == "yes":Snow makes me hungry!|What a pretty day!}} I want to make pancakes outside. Can you help me get the food?
# speaker: {parent2_name}
I need three things. First, a basket of eggs. Our neighbors left it for us by the barn.
# speaker: {parent2_name}
Next, my blueberries. I left a whole bucket by the creek. Oops!
# speaker: {parent2_name}
Last, some syrup. I bet {friend2_name} has some.
# speaker: {other}
Pancakes! We're on it!
-> END

=== q_pancakes_find_eggs ===
# speaker: {leader}
Got the eggs! Walk softly, so they don't crack.
# speaker: {other}
Now the blueberries. {parent2_name} left them by the creek.
-> END

=== q_pancakes_find_berries ===
# speaker: {other}
A whole bucket of blueberries! Can I eat just one?
# speaker: {leader}
Just one! Now let's ask {friend2_name} for syrup.
-> END

=== q_pancakes_ask_syrup ===
# speaker: {leader}
Hi, {friend2_name}! Do you have any syrup? We're making pancakes!
# speaker: {friend2_name}
Pancakes? Like the dragon in my book! Here, take this big bottle.
# speaker: {other}
Thank you! We'll save you one.
-> END

=== q_pancakes_give_food ===
# speaker: {parent2_name}
Eggs, blueberries and syrup! You found it all!
# speaker: {parent2_name}
I'll cook, and you stack. Talk to me any time to play!
# speaker: {leader}
Let's make a tower as tall as a dragon!
-> END

=== q_pancakes_stuck ===
{ step:
- "find_eggs":
  { hint == "1":The basket of eggs is by the barn, next to the goats.|Walk past the goats to the white barn. The eggs are on the ground in front of it.} # speaker: {parent2_name}
- "find_berries":
  { hint == "1":I left my blueberries by the creek. Look for a red bucket!|Go to the round target in the big field. Walk to the water and look for the red bucket.} # speaker: {parent2_name}
- "ask_syrup":
  { hint == "1":Pancakes need syrup! Did you ask {friend2_name} yet?|{friend2_name} is at her house, up the street. Press Action next to her to ask for syrup.} # speaker: {parent2_name}
- "give_food":
  { hint == "1":Do you have it all? {parent2_name} is ready to cook!|{parent2_name} is by our front door. Press Action next to her to give her the food.} # speaker: {parent_name}
}
-> END

=== q_pancakes_locked ===
{ stage == "done":
  # speaker: {parent2_name}
  I still need a few things. Eggs from the barn, blueberries from the creek, and syrup from {friend2_name}!
- else:
  # speaker: {leader}
  Pancakes later! First we have to find {pet}.
}
-> END

=== q_pancakes_invite ===
~ outcome = ""
# speaker: {parent2_name}
The griddle is hot! Who wants to stack pancakes?
+ [Stack pancakes!]
  ~ outcome = "stack"
  # speaker: {parent2_name}
  Drop each one right in the middle, or the tower will lean!
+ [Maybe later]
  # speaker: {parent2_name}
  Okay! Come back when you're hungry.
- -> END

// ---------------------------------------------------------------- strawberry tag in Mom's garden
=== q_garden_offer ===
# speaker: {parent2_name}
{ snow == "yes":Look, my strawberries grow even in the snow!|My strawberries are ripe!} Do you know what that means? It's time for strawberry tag!
# speaker: {leader}
What's strawberry tag?
# speaker: {parent2_name}
I run and pick all the berries, and you try to catch me with a hug. But watch out for my soap bucket!
# speaker: {parent2_name}
It's best with lots of friends. Can you invite {friend1_name}, {friend2_name} and {friend3_name}?
# speaker: {parent2_name}
And please bring back my berry basket. I left it at the playground.
# speaker: {other}
Everyone is invited! Let's go!
-> END

=== q_garden_ask_friend1 ===
# speaker: {leader}
Hi, {friend1_name}! Do you want to play tag in our garden?
# speaker: {friend1_name}
Yes! I'm super fast. Your mom won't get away from me!
# speaker: {other}
Great! {friend2_name} is next.
-> END

=== q_garden_ask_friend2 ===
# speaker: {other}
{friend2_name}! {parent2_name} is playing strawberry tag with us. Will you come?
# speaker: {friend2_name}
Tag and strawberries? I'll put a bookmark in my book and come right over!
# speaker: {leader}
Now let's ask {friend3_name}.
-> END

=== q_garden_ask_friend3 ===
# speaker: {leader}
{friend3_name}, we need you! Can you help us catch {parent2_name}?
# speaker: {friend3_name}
I'm in! I'll block the way, just like in basketball.
# speaker: {other}
Now we just need the berry basket from the playground.
-> END

=== q_garden_find_basket ===
# speaker: {other}
Here's the basket! It still has some berries in it.
# speaker: {leader}
Don't eat them all! Let's tell {parent2_name} that everyone is coming.
-> END

=== q_garden_tell_mom ===
# speaker: {parent2_name}
Everyone is coming? And you found my basket! Thank you!
# speaker: {parent2_name}
Talk to me any time to play. You can chase me, or you can even be me!
# speaker: {leader}
Get ready for a big hug, {parent2_name}!
-> END

=== q_garden_stuck ===
{ step:
- "ask_friend1":
  { hint == "1":Did you invite {friend1_name} yet? She loves tag!|{friend1_name} is at her house, across the street. Press Action next to her to invite her.} # speaker: {parent2_name}
- "ask_friend2":
  { hint == "1":{friend2_name} would love to come too. Have you asked her?|{friend2_name} is at her house, up the street. Press Action next to her to invite her.} # speaker: {parent2_name}
- "ask_friend3":
  { hint == "1":One more friend to invite! Who likes basketball?|{friend3_name} is at the basketball court. Press Action next to her to invite her.} # speaker: {parent2_name}
- "find_basket":
  { hint == "1":My berry basket is where you like to slide and swing.|Go to the playground. The basket is on the ground near the slide.} # speaker: {parent2_name}
- "tell_mom":
  { hint == "1":Is everyone coming? {parent2_name} can't wait to hear!|{parent2_name} is by our front door. Press Action next to her to tell her.} # speaker: {parent_name}
}
-> END

=== q_garden_locked ===
~ outcome = ""
{ stage != "done":
  # speaker: {leader}
  Tag can wait! First we have to find {pet}.
  -> END
}
# speaker: {parent2_name}
Is everyone coming to play tag? Ask {friend1_name}, {friend2_name} and {friend3_name}, and find my berry basket!
# speaker: {parent2_name}
Or do you want to stack pancakes first?
+ [Stack pancakes!]
  ~ outcome = "stack"
  # speaker: {parent2_name}
  Drop each one right in the middle, or the tower will lean!
+ [We're on it!]
  # speaker: {parent2_name}
  Hurry back!
- -> END

// Mom has two games by now, so she asks which one
=== q_garden_invite ===
~ outcome = ""
# speaker: {parent2_name}
What should we play today?
+ [Strawberry tag!]
  ~ outcome = "tag"
  # speaker: {parent2_name}
  On your mark, get set, hug!
+ [Stack pancakes!]
  ~ outcome = "stack"
  # speaker: {parent2_name}
  Drop each one right in the middle, or the tower will lean!
+ [Maybe later]
  # speaker: {parent2_name}
  Okay! I'll be right here.
- -> END

// ---------------------------------------------------------------- Stormy's cat tree
=== q_cattree_offer ===
# speaker: {parent_name}
{cat} climbs everything! The curtains, the couch, my leg... So I'm building her a cat tree. A really tall one!
# speaker: {parent_name}
I need rope for the climbing posts. I lent mine to {friend3_name}. Can you ask her for it?
# speaker: {parent_name}
And {cat} needs her toys. She likes to hide them in the bushes by the creek.
# speaker: {leader}
Rope and toys. We can do that!
-> END

=== q_cattree_ask_rope ===
# speaker: {leader}
Hi, {friend3_name}! Do you still have {parent_name}'s rope? It's for {cat}'s cat tree.
# speaker: {friend3_name}
Yes, here you go! I used it to jump rope. I got to one hundred!
# speaker: {other}
Wow! Now let's find the toys. {cat} hides them by the creek.
-> END

=== q_cattree_find_toys ===
# speaker: {other}
Yarn, a bouncy ball and a wind-up mouse! {cat} has a lot of toys.
# speaker: {leader}
Let's take it all home to {cat}!
-> END

=== q_cattree_to_tree ===
# speaker: {parent_name}
You found it all! I'll wrap the rope around the posts... There! What do you think, {cat}?
# speaker: {cat}
Mrrrow! ({cat} zooms to the very top. Oops! Her jingle bells fall off, and she tosses her yarn!)
# speaker: {other}
Hey! She wants to play! Let's find her bells and climb up to pet her.
# speaker: {leader}
Press Action next to {cat} to play. Watch out for flying toys!
-> END

=== q_cattree_stuck ===
{ step:
- "ask_rope":
  { hint == "1":Did you get my rope back yet? {friend3_name} has it.|{friend3_name} is at the basketball court. Press Action next to her to ask for the rope.} # speaker: {parent_name}
- "find_toys":
  { hint == "1":{cat} hides her toys in the bushes. Listen for the water!|Go past the round target in the big field, up to the creek. Look for a gray basket there.} # speaker: {parent_name}
- "to_tree":
  { hint == "1":You have it all! {cat} is waiting at home.|{cat} is beside our house, just past the little library box. Walk right up to her.} # speaker: {parent2_name}
}
-> END

=== q_cattree_locked ===
{ stage == "done":
  # speaker: {cat}
  Mrrp? ({cat} can't wait for her cat tree! {parent_name} still needs the rope and her toys to finish it.)
- else:
  # speaker: {leader}
  Playtime later! First we have to find {pet}.
}
-> END

=== q_cattree_invite ===
~ outcome = ""
# speaker: {cat}
Mrrrow! ({cat} looks up at her cat tree. Then she looks at you. Her tail goes swish, swish.)
+ [Climb the cat tree!]
  ~ outcome = "climb"
  # speaker: {leader}
  Here we come, {cat}! Watch out for toys!
+ [Just pet {cat}]
  # speaker: {cat}
  Prrrrr... ({cat} rubs her chin on your hand.)
- -> END

// ---------------------------------------------------------------- the mystery key
// Nobody gives this one: the pet that came home found an old key. The key opens a box with the
// sticker book in it.
=== q_key_look ===
# speaker: {leader}
What do you have there, {pet}? Something shiny... It's an old key!
# speaker: {other}
There's a tag on it. It says, "Look by the sign where silly fish splash."
# speaker: {leader}
It's a riddle! Where do fish splash around here?
-> END

=== q_key_fish_sign ===
# speaker: {other}
Look! There's a note tucked behind the fishing sign!
# speaker: {leader}
"Good job! Now look where long tails swish and big teeth crunch."
# speaker: {other}
Long tails? Big teeth? Who could that be?
-> END

=== q_key_open_box ===
# speaker: {other}
An old box by the horses! It has a keyhole. Try {pet}'s key!
# speaker: {leader}
Click! It's a sticker book! "For two explorers who bring lost friends home."
# speaker: {other}
We have some stickers already! But look at all the empty spots. Let's fill them up!
# speaker: {leader}
Who hid it here? It isn't signed. There's only a muddy paw print...
-> END

=== q_key_stuck ===
{ step:
- "look":
  { hint == "1":{pet} found something shiny! Come home and take a look.|{pet} is close to our front door. Walk up and press Action to see the shiny thing.} # speaker: {parent2_name}
- "fish_sign":
  { hint == "1":Silly fish? {friend3_name} says the creek is full of them!|There's a fishing sign where the big field meets the creek. Go look at it!} # speaker: {parent_name}
- "open_box":
  { hint == "1":Long tails and big teeth? I know someone like that. They love apples!|It's the horses! Go through the gate behind our house. The box is above the horse fence.} # speaker: {parent2_name}
}
-> END

// ---------------------------------------------------------------- a surprise in the backyard
// The birthday ending (src/services/birthday.ts). Nobody gives the surprise away! The words said
// at the party are in content/birthday.json.
=== q_party_parent ===
# speaker: {parent_name}
Who, me? I'm not hiding anything! Maybe go look in the backyard.
-> END

=== q_party_parent2 ===
# speaker: {parent2_name}
Oh! Hi, girls! Can you go check the backyard for me? No reason!
-> END

=== q_party_stuck ===
{ step:
- "to_yard":
  { hint == "1":Can you two come to the backyard? There's something you need to see!|Walk up the path next to our garage. Then open the big wooden gate to the backyard!} # speaker: {parent2_name}
}
-> END

// ---------------------------------------------------------------- the big tree on the street
// The Christmas ending (src/services/christmas.ts). The words said there are in content/christmas.json.
=== q_christmas_parent ===
# speaker: {parent_name}
Brr! Did you see the big tree down the street? Everyone is going!
-> END

=== q_christmas_parent2 ===
# speaker: {parent2_name}
Merry Christmas, girls! Go look at the big tree. Its lights are still off!
-> END

=== q_christmas_stuck ===
{ step:
- "to_tree":
  { hint == "1":There's a big Christmas tree on our street! Come see it!|Go out our front door and follow the sidewalk past the house next door. The tree is right after it.} # speaker: {parent2_name}
}
-> END

// ---------------------------------------------------------------- no quest going
// Said when the twins are exploring and someone has a new quest for them (giver).
=== q_explore_stuck ===
{ giver:
- "parent": {parent_name} has something fun for you to do. Come home and talk to him! # speaker: {parent2_name}
- "parent2": {parent2_name} has an idea for you two. Come home and talk to her! # speaker: {parent_name}
- "friend1": {friend1_name} has big news! Visit her across the street. # speaker: {parent2_name}
- "friend2": {friend2_name} needs a little help. She's at her house, up the street. # speaker: {parent2_name}
- "friend3": {friend3_name} needs your help! She's at the basketball court. # speaker: {parent2_name}
}
-> END
