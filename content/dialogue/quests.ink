// Side quests: one quest per minigame, each offered by someone once the lost pet is home.
// The quests themselves are data in src/services/quests.ts; this file is what people say.
//
// Knot names (the game looks them up by name):
//   q_<quest>_offer    the person offering the quest asks for help
//   q_<quest>_<step>   said when that step is done (talking to someone, picking something up,
//                      or getting somewhere)
//   q_<quest>_locked   a hint, when the twins try the minigame before its quest is done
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
VAR cat2 = "Cubby"
// set by a choice, for the game to act on once the talk ends (Dad's golf invite: "range" or
// "course"; the bird chase: "cubby" or "bird")
VAR outcome = ""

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

=== q_library_locked ===
{ stage == "done":
  # speaker: {leader}
  The little library is full of books. Maybe {friend2_name} has one to bring back?
- else:
  # speaker: {leader}
  Books later! First we have to find {pet}.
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
I think you left them in the backyard. Find them, then hop on your bikes.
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

=== q_bikes_locked ===
{ stage == "done":
  # speaker: {leader}
  We can't ride without our helmets. Let's ask {parent2_name} where they are.
- else:
  # speaker: {leader}
  Bikes later! First we have to find {pet}.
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
Find all three, and I'll take you golfing. The driving range, or a round on the course!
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
Grab your clubs. Talk to me any time and we'll go to the driving range or play the course!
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
Want to go golfing? Where should we go?
+ [The driving range]
  ~ outcome = "range"
  # speaker: {parent_name}
  Let's hit some balls at the flags! Steer, then press once to aim and once to swing.
+ [The golf course]
  ~ outcome = "course"
  # speaker: {parent_name}
  Three holes, and watch out for the creek! Steer, then press once to aim and once to swing.
+ [Maybe later]
  # speaker: {parent_name}
  Okay! Just ask when you want to play.
- -> END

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
Tick, tick, tick! Here it is, in the grass.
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

=== q_lava_locked ===
{ stage == "done":
  # speaker: {leader}
  This would be a great place for a hopping game. Maybe {friend1_name} knows one!
- else:
  # speaker: {leader}
  Playtime later! First we have to find {pet}.
}
-> END
