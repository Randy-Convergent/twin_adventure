// Inside the family's house: what the twins say about the things they look at (Action beside one),
// and the pets when they are in.
//
// How the game uses this file (src/scenes/house.ts):
//  - Knots are named house_<thing>. Each thing's knot is its `look` in content/house.json.
//  - {sky} is "day" or "night", {snow} and {lights} are "yes" or "no". Things for the season
//    (the tree, the elf) are only out while the Christmas lights are on.
//  - Nothing here may be needed for a quest: looking around is just for fun.

VAR leader = "Amelia"
VAR other = "Madison"
VAR parent_name = "Dad"
VAR parent2_name = "Mom"
VAR dog = "Lilly"
VAR cat = "Stormy"
VAR cat2 = "Cubby"
VAR sky = "day"
VAR snow = "no"
VAR lights = "no"

=== house_map ===
The map is for outside. In here, we know the way! # speaker: {leader}
-> END

// ---------------------------------------------------------------- living room
=== house_cat_tree ===
{ shuffle:
- This is where {cat} looks out over everybody. She thinks she is the queen. # speaker: {leader}
- There is so much fluff on here. We could make another cat! # speaker: {other}
}
-> END

=== house_fireplace ===
{ lights == "yes": Five stockings, all in a row. No peeking! # speaker: {leader} }
{ shuffle:
- Ahh. So warm. My toes are happy now. # speaker: {leader}
- { snow == "yes":Best spot in the house after a snowball fight.|This is the best spot for hot cocoa.} # speaker: {other}
}
-> END

=== house_sofa ===
{ shuffle:
- Four seats, and {dog} wants all of them. # speaker: {leader}
- I found a sock, a crayon and three crackers in the cushions! # speaker: {other}
- { sky == "night":Movie night! I get to pick this time.|If we sit here, we can see the whole backyard.} # speaker: {leader}
}
-> END

=== house_chair ===
{ shuffle:
- This chair spins! Do ten turns, then try to walk. # speaker: {other}
- It feels like sitting on a big marshmallow. # speaker: {leader}
}
-> END

=== house_tree ===
{ shuffle:
- Look at all the lights! I can see my face in the shiny ones. # speaker: {leader}
- I shook one present. It did not make a sound. Very sneaky! # speaker: {other}
- {cat2} tried to climb it. Twice! # speaker: {leader}
}
-> END

=== house_stairs ===
Upstairs has to wait. Let's look around down here first! # speaker: {leader}
-> END

// ---------------------------------------------------------------- dining room and kitchen
=== house_slider ===
{ sky == "night":
  { snow == "yes":The snow on the deck glows in the dark!|It's dark out. I can see us in the glass. Hi, us!} # speaker: {leader}
- else:
  { snow == "yes":The whole deck is white. It looks like a cake!|The deck is right out there. The front door is quicker, though.} # speaker: {leader}
}
-> END

=== house_table ===
{ shuffle:
- Somebody left a board game out. It's my turn, I think! # speaker: {leader}
- This is the spot for homework. And pancakes. Mostly pancakes. # speaker: {other}
}
-> END

=== house_sink ===
{ shuffle:
- Wash hands first, snack second. That's the rule. # speaker: {leader}
- {parent2_name}'s red mixer! It makes the best cookie dough. # speaker: {other}
}
-> END

=== house_stove ===
Something smells good. We leave the stove to {parent_name} and {parent2_name}. # speaker: {leader}
-> END

=== house_fridge ===
{ shuffle:
- We made all these pictures! The rainbow one is mine. # speaker: {leader}
- The tree one is mine. I used up the whole green crayon. # speaker: {other}
- What's in the fridge? Cheese, more cheese, and one pickle. # speaker: {leader}
}
-> END

=== house_island ===
{ shuffle:
- Cookies! One for you and one for me. # speaker: {leader}
- Is it a banana kind of day or an apple kind of day? # speaker: {other}
}
-> END

=== house_pantry ===
The pantry! Crackers, noodles, and a whole shelf of soup. # speaker: {leader}
-> END

=== house_desk ===
{ shuffle:
- This desk goes up and down! It's a desk elevator. # speaker: {leader}
- A cup full of pencils, and not one of them is sharp. # speaker: {other}
}
-> END

=== house_plants ===
{parent2_name}'s plants look thirsty. Here you go, little guys! # speaker: {leader}
-> END

// ---------------------------------------------------------------- hallway
=== house_skates ===
{ shuffle:
- My roller skates! No skating in the house. I know, I know. # speaker: {leader}
- So many shoes. How many feet do we have? # speaker: {other}
}
-> END

=== house_elf ===
{ shuffle:
- That elf was not looking this way before. Was he? # speaker: {leader}
- Hello, Mister Elf. We have been very, very good. # speaker: {other}
}
-> END

=== house_garage ===
That's the door to the garage. It's full of bikes and boxes. # speaker: {leader}
-> END

=== house_pet_door ===
{ shuffle:
- The cats have their own little door. No knocking needed! # speaker: {leader}
- I could fit through there when I was a baby. I think. # speaker: {other}
}
-> END

=== house_coats ===
{ snow == "yes":Coats, hats, mittens. We are ready for snow!|There's a coat for every kind of day.} # speaker: {leader}
-> END

=== house_mirror ===
{ shuffle:
- Mirror, mirror, on the wall. There are two of us in all! # speaker: {leader}
- Walkie-talkies! Come in, {leader}. Do you hear me? Over! # speaker: {other}
}
-> END

=== house_leashes ===
{dog} hears a leash from any room in the house. Watch her ears! # speaker: {leader}
-> END

=== house_glass_doors ===
Two glass doors that open at the same time. So fancy! # speaker: {leader}
-> END

=== house_side_door ===
It's a closet. The good stuff is in the one under the stairs! # speaker: {leader}
-> END

=== house_closet ===
{ shuffle:
- Our backpacks! Mine is the pink one. Or was it the purple one? # speaker: {leader}
- This is the best spot for hide-and-seek. Don't tell! # speaker: {other}
}
-> END

// ---------------------------------------------------------------- bathroom
=== house_bath_sink ===
I'm brushing my teeth with my finger. Just for practice. # speaker: {leader}
-> END

=== house_bath_window ===
{ sky == "night":I can see the moon from here!|I can see a little bit of sky from here.} # speaker: {leader}
-> END

=== house_toilet ===
Um. Knock first next time! # speaker: {leader}
-> END

=== house_vase ===
These flowers never need water. That's my kind of plant. # speaker: {leader}
-> END

// ---------------------------------------------------------------- front room
=== house_bookcases ===
{ shuffle:
- So many books! I bet it would take a hundred years to read them all. # speaker: {leader}
- Shh. Listen. The gold clock goes tick, tick, tick. # speaker: {other}
- These old books all match. They look like they know secrets. # speaker: {leader}
}
-> END

=== house_tall_shelf ===
I count fifteen little cubbies. I counted twice to be sure! # speaker: {leader}
-> END

=== house_mini_trampoline ===
{ shuffle:
- Boing, boing... It's a trampoline just my size! # speaker: {leader}
- The big one is outside. This one is for rainy days. # speaker: {other}
- See the dartboard up there? The red dot in the middle is the best spot. # speaker: {leader}
}
-> END

// The family's own story, told by the parent. Keep it to exactly these facts.
=== house_navy_wings ===
These are Grandpa Ralph's Navy ribbons and gold pilot wings. # speaker: {leader}
He flew planes in Korea and Vietnam. # speaker: {other}
He served for 30 years and retired as a captain. # speaker: {leader}
-> END

=== house_hiking_packs ===
{ shuffle:
- These are for hiking. This one is almost as big as me! # speaker: {leader}
- Snacks go in first. That's the most important hiking rule. # speaker: {other}
}
-> END

=== house_dog_bed ===
{ shuffle:
- This is {dog}'s bed. It's squishy. I checked. # speaker: {leader}
- {dog} has the softest bed in the whole house. # speaker: {other}
}
-> END

=== house_bed ===
{ sky == "night":This bed looks so cozy. I could fall asleep right... now.|One big flop? No. Somebody just made it.} # speaker: {leader}
-> END

=== house_side_table ===
Yarn! We could knit a hat. A very tiny hat for {cat}. # speaker: {leader}
-> END

=== house_cube_shelf ===
Unicorns AND stars on one blanket. That's the best kind! # speaker: {leader}
-> END

=== house_front_desk ===
{ shuffle:
- This desk goes around the corner. We could both draw at the same time! # speaker: {leader}
- Paper, pencils and a good lamp. Let's draw something later. # speaker: {other}
}
-> END

// ---------------------------------------------------------------- the pets, when they are in
=== house_lilly ===
{ shuffle:
- Woof! (She rolls over for a belly rub.) # speaker: {dog}
- (Her tail goes thump, thump, thump on the carpet.) # speaker: {dog}
}
-> END

=== house_stormy ===
{ shuffle:
- Mrrow. (She looks down at you from her tower.) # speaker: {cat}
- (She gives you a slow blink. That means "I love you" in cat.) # speaker: {cat}
}
-> END

=== house_cubby ===
{ shuffle:
- Purrrr. (She came in to get warm.) # speaker: {cat2}
- (She bumps her head on your hand. More pets, please!) # speaker: {cat2}
}
-> END
