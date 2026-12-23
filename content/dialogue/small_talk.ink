// Small talk about the world: what people say when it is night, when there is snow, when the
// Christmas lights and decorations are up, and on a plain day.
//
// How the game uses this file (src/services/small-talk.ts):
//  - Knots are named talk_<who>_<subject>. The subjects are snow, lights, night and day (day is
//    only used when none of the others is going on).
//  - The game says one of these before a person's other lines, or in place of an unimportant one.
//    So never put anything here that the twins need to know.
//  - {sky} is "day" or "night", {snow} and {lights} are "yes" or "no". Use them so that a line
//    fits everything on screen: a night line may be said in the snow, and a snow line at night.
//    Night only looks like night after sunset, so day lines should also fit a pink evening.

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
VAR sky = "day"
VAR snow = "no"
VAR lights = "no"

// ---------------------------------------------------------------- Dad
=== talk_parent_snow ===
{ shuffle:
- Snow! I should shovel the driveway. Or I could make a snow angel. Snow angel it is! # speaker: {parent_name}
- I caught a snowflake on my tongue. It tasted like... water! # speaker: {parent_name}
}
-> END

=== talk_parent_lights ===
{ shuffle:
- { sky == "night":Look at our lights! I only got tangled up four times.|I hung up all these lights. I only got tangled up four times!} # speaker: {parent_name}
- Merry Christmas, you two! I tested every single bulb. Twice! # speaker: {parent_name}
}
-> END

=== talk_parent_night ===
{ shuffle:
- { snow == "yes":Look how the snow glows in the dark! We hardly need a flashlight.|Wow, look at all those stars! I found the Big Dipper.} # speaker: {parent_name}
- It's nice and quiet at night. Did you hear that? That was my tummy. # speaker: {parent_name}
}
-> END

=== talk_parent_day ===
{ shuffle:
- What do you call a sleeping dinosaur? A dino-snore! # speaker: {parent_name}
- It's a good day to be outside. Every day is, if you ask me! # speaker: {parent_name}
}
-> END

// ---------------------------------------------------------------- Mom
=== talk_parent2_snow ===
{ shuffle:
- Brr! Zip up your coats, girls. There will be hot cocoa when you come in! # speaker: {parent2_name}
- Look, no two snowflakes are the same. Even twin snowflakes! # speaker: {parent2_name}
}
-> END

=== talk_parent2_lights ===
{ shuffle:
- { sky == "night":Our whole street is glowing! Isn't it pretty?|The whole street is dressed up for Christmas! Wait until you see it after dark.} # speaker: {parent2_name}
- Merry Christmas, my sweet girls! Which house has your favorite decorations? # speaker: {parent2_name}
}
-> END

=== talk_parent2_night ===
{ shuffle:
- It's dark out, so stick together, you two. # speaker: {parent2_name}
- { snow == "yes":A quiet, snowy night. I could stand here for hours!|Can you hear how quiet it is? Even the birds are asleep.} # speaker: {parent2_name}
}
-> END

=== talk_parent2_day ===
{ shuffle:
- Fresh air is good for you. Take a big, deep breath! # speaker: {parent2_name}
- I love seeing you two play together. # speaker: {parent2_name}
}
-> END

// ---------------------------------------------------------------- Ellie
=== talk_friend1_snow ===
{ shuffle:
- Snow! Snow! Snow! I'm going to roll the biggest snowball in the world! # speaker: {friend1_name}
- My boots go crunch, crunch, crunch. It's the best sound ever! # speaker: {friend1_name}
}
-> END

=== talk_friend1_lights ===
{ shuffle:
- Merry Christmas, {leader}! Merry Christmas, {other}! Did you see the reindeer? # speaker: {friend1_name}
- { sky == "night":I'm trying to count all the lights. I keep losing count!|I can't wait for dark, so all the lights can shine!} # speaker: {friend1_name}
}
-> END

=== talk_friend1_night ===
{ shuffle:
- Hi, night owls! Hoo, hoo! That's owl for hello. # speaker: {friend1_name}
- { snow == "yes":It's dark AND snowy! This is the best night ever!|I made a wish on a star. I can't tell you what it was!} # speaker: {friend1_name}
}
-> END

=== talk_friend1_day ===
{ shuffle:
- That cloud looks like a bunny. No, wait. A bunny on a skateboard! # speaker: {friend1_name}
- Want to have a staring contest? Ready, go! ...Oops, I blinked. # speaker: {friend1_name}
}
-> END

// ---------------------------------------------------------------- Marge
=== talk_friend2_snow ===
{ shuffle:
- I tried a cartwheel in the snow. Now there's snow in my ears! # speaker: {friend2_name}
- Do you think snowmen get cold? I might give mine a scarf. # speaker: {friend2_name}
}
-> END

=== talk_friend2_lights ===
{ shuffle:
- The candy canes are just for decoration. I checked. # speaker: {friend2_name}
- Merry Christmas! Our street looks like a storybook! # speaker: {friend2_name}
}
-> END

=== talk_friend2_night ===
{ shuffle:
- I brought a flashlight, so I can read in the dark! # speaker: {friend2_name}
- { snow == "yes":Shh! When it snows at night, the whole world whispers.|I bet the moon is following us. Every time I walk, it walks too!} # speaker: {friend2_name}
}
-> END

=== talk_friend2_day ===
{ shuffle:
- I can hop on one foot all the way to the mailbox. Want to see? # speaker: {friend2_name}
- Good spot, isn't it? You can see the whole street from here. # speaker: {friend2_name}
}
-> END

// ---------------------------------------------------------------- Olivia
=== talk_friend3_snow ===
{ shuffle:
- I drew a picture in the snow with a stick. Then it snowed on top. Now it's a secret picture! # speaker: {friend3_name}
- Have you ever tried to dribble a ball in the snow? It just goes plop! # speaker: {friend3_name}
}
-> END

=== talk_friend3_lights ===
{ shuffle:
- Red, green, blue, gold! I want to draw all these Christmas colors. # speaker: {friend3_name}
- Merry Christmas! I made cards for everybody, with extra glitter. # speaker: {friend3_name}
}
-> END

=== talk_friend3_night ===
{ shuffle:
- It's hard to see the hoop in the dark. That's my excuse for missing! # speaker: {friend3_name}
- { snow == "yes":Dark sky, white snow. It looks just like a painting!|I'm drawing the night sky. I need a LOT of black crayon.} # speaker: {friend3_name}
}
-> END

=== talk_friend3_day ===
{ shuffle:
- I'm looking for something to draw. Hold still! Okay, got it. # speaker: {friend3_name}
- I made three baskets in a row! Then I made zero baskets in a row. # speaker: {friend3_name}
}
-> END

// ---------------------------------------------------------------- the jogger
=== talk_jogger_snow ===
{ shuffle:
- Hi, {leader}! Running in the snow is slow. I call it slogging! # speaker: Jogger
- Brr! If I keep moving, I stay nice and warm. # speaker: Jogger
}
-> END

=== talk_jogger_lights ===
{ shuffle:
- Merry Christmas! I run one extra lap just to see all the decorations. # speaker: Jogger
- I hum Christmas songs while I run. Jingle, huff, jingle, puff! # speaker: Jogger
}
-> END

=== talk_jogger_night ===
{ shuffle:
- Good evening! I love a night run. It's so peaceful out here. # speaker: Jogger
- Hi there! I almost didn't see you in the dark! # speaker: Jogger
}
-> END

=== talk_jogger_day ===
{ shuffle:
- Hi, {leader}! Hi, {other}! It's a great day for a run! # speaker: Jogger
- Phew! Time to stretch. Reach up high, then touch your toes! # speaker: Jogger
}
-> END

// ---------------------------------------------------------------- the mail carrier
=== talk_mail_carrier_snow ===
{ shuffle:
- Rain, snow or shine, the mail gets delivered! But my toes are chilly. # speaker: Mail carrier
- I had to brush the snow off every mailbox. They all had little white hats! # speaker: Mail carrier
}
-> END

=== talk_mail_carrier_lights ===
{ shuffle:
- Merry Christmas! My bag is full of Christmas cards. # speaker: Mail carrier
- I get to see everybody's decorations on my route. Best job in the world! # speaker: Mail carrier
}
-> END

=== talk_mail_carrier_night ===
{ shuffle:
- Good evening! There is so much mail that I'm still working. # speaker: Mail carrier
- It's hard to read the names on the letters in the dark. Good thing I know everybody! # speaker: Mail carrier
}
-> END

=== talk_mail_carrier_day ===
{ shuffle:
- Good day, {leader}! A letter is like a hug in an envelope. # speaker: Mail carrier
- Good day, {other}! My bag gets lighter at every house. # speaker: Mail carrier
}
-> END

// ---------------------------------------------------------------- the dog walker
=== talk_dog_walker_snow ===
{ shuffle:
- Biscuit stuck her whole nose in the snow. Achoo! Bless you, Biscuit. # speaker: Dog walker
- Biscuit thinks the snow is a snack. Silly dog! # speaker: Dog walker
}
-> END

=== talk_dog_walker_lights ===
{ shuffle:
- Merry Christmas! Biscuit barked hello to a reindeer. It didn't bark back. # speaker: Dog walker
- Biscuit wants a big bone for Christmas. She told me so. # speaker: Dog walker
}
-> END

=== talk_dog_walker_night ===
{ shuffle:
- Good evening! Biscuit likes one more walk before she goes to sleep. # speaker: Dog walker
- Biscuit can smell her way home in the dark. I just follow her! # speaker: Dog walker
}
-> END

=== talk_dog_walker_day ===
{ shuffle:
- What a good day for a walk! Biscuit says every day is. # speaker: Dog walker
- Biscuit found a stick! It's bigger than she is. # speaker: Dog walker
}
-> END

// ---------------------------------------------------------------- the pets, once the lost one is home
=== talk_lilly_snow ===
{ shuffle:
- Woof! ({dog} dives into the snow. Only her tail sticks out!) # speaker: {dog}
- Snap! Snap! ({dog} tries to eat every snowflake.) # speaker: {dog}
}
-> END

=== talk_lilly_lights ===
{ shuffle:
- Sniff, sniff. ({dog} checks the candy canes. She is a good girl and does not lick them.) # speaker: {dog}
- Woof! ({dog} wags her tail. She hopes Christmas means treats.) # speaker: {dog}
}
-> END

=== talk_lilly_night ===
{ shuffle:
- Yaaawn. ({dog} is sleepy, but she does not want to miss anything.) # speaker: {dog}
- Woof? ({dog} hears an owl. Who? Who?) # speaker: {dog}
}
-> END

=== talk_lilly_day ===
{ shuffle:
- Woof! ({dog} spins in a circle. Then she spins the other way.) # speaker: {dog}
- Pant, pant, pant. ({dog} gives you her biggest smile.) # speaker: {dog}
}
-> END


// ---------------------------------------------------------------- stormy
=== talk_stormy_snow ===
{ shuffle:
- Mrrp! ({cat} lifts one paw, then the next. The snow is cold on her toes!) # speaker: {cat}
- Mew. ({cat} has a snowflake on her nose.) # speaker: {cat}
}
-> END

=== talk_stormy_lights ===
{ shuffle:
- Mrrp! ({cat} looks at the Christmas lights. So many shiny things to chase!) # speaker: {cat}
- Mew. ({cat} wants to bat at a Christmas wreath. Just one little tap.) # speaker: {cat}
}
-> END

=== talk_stormy_night ===
{ shuffle:
- Mrrp. ({cat} can see in the dark. She thinks that is very handy.) # speaker: {cat}
- Mew! ({cat}'s eyes glow like two tiny lamps.) # speaker: {cat}
}
-> END

=== talk_stormy_day ===
{ shuffle:
- Mrrp! ({cat} chases her own tail. She almost had it!) # speaker: {cat}
- Prrrr. ({cat} would like you to scratch her chin.) # speaker: {cat}
}
-> END


// ---------------------------------------------------------------- cubby
=== talk_cubby_snow ===
{ shuffle:
- Mrow. ({cat2} looks at the snow. {cat2} looks at the front door. She picks the door.) # speaker: {cat2}
- Brrrow? ({cat2} curls up tight, like a furry snowball.) # speaker: {cat2}
}
-> END

=== talk_cubby_lights ===
{ shuffle:
- Prrrrr. ({cat2} thinks all these Christmas lights are just for her.) # speaker: {cat2}
- Mrow. ({cat2} would like a nap for Christmas. A long one.) # speaker: {cat2}
}
-> END

=== talk_cubby_night ===
{ shuffle:
- Prrrrr. ({cat2} naps in the day, so she can rest at night.) # speaker: {cat2}
- Mrow? ({cat2} blinks in the dark. Is it time for a snack?) # speaker: {cat2}
}
-> END

=== talk_cubby_day ===
{ shuffle:
- Mrow. ({cat2} stretches one leg. That is enough work for today.) # speaker: {cat2}
- Prrrrr. ({cat2} pats your shoe with her paw.) # speaker: {cat2}
}
-> END


// ---------------------------------------------------------------- the pasture animals, once the lost pet is home
=== talk_goat_snow ===
{ shuffle:
- Meeeh! (The goat ate some snow. It says it needs salt.) # speaker: Goat
- Mehh! (The goat has a tiny pile of snow on its head. It looks proud.) # speaker: Goat
}
-> END

=== talk_goat_lights ===
{ shuffle:
- Meeeh! (The goat wonders what Christmas lights taste like. No, goat!) # speaker: Goat
- Meh-eh-eh! (The goat is singing a Christmas carol. It only knows one word.) # speaker: Goat
}
-> END

=== talk_goat_night ===
{ shuffle:
- Mehh... (The goat is counting sheep. It keeps losing count.) # speaker: Goat
- Meeeh? (The goat thinks it is past your snack time. And its snack time.) # speaker: Goat
}
-> END

=== talk_goat_day ===
{ shuffle:
- Meeeh! (The goat jumps straight up. No reason. It just felt like it.) # speaker: Goat
- Mehh. (The goat chews, and chews, and chews.) # speaker: Goat
}
-> END


// ---------------------------------------------------------------- horse
=== talk_horse_snow ===
{ shuffle:
- Pfffbbt! (The horse blows, and snow flies everywhere!) # speaker: Horse
- Neigh! (The horse stomps in the snow. Crunch, crunch!) # speaker: Horse
}
-> END

=== talk_horse_lights ===
{ shuffle:
- Neigh! (The horse would like to pull a Christmas sleigh. Jingle, jingle!) # speaker: Horse
- Nicker. (The horse heard there are reindeer around. It wants to meet one.) # speaker: Horse
}
-> END

=== talk_horse_night ===
{ shuffle:
- Hrrrm. (The horse is almost asleep, standing up.) # speaker: Horse
- Nicker. (The horse says good night. Then it asks for one more apple.) # speaker: Horse
}
-> END

=== talk_horse_day ===
{ shuffle:
- Neigh! (The horse swishes its tail. Hello, hello!) # speaker: Horse
- Hrrrm. (The horse leans over the fence for a nose rub.) # speaker: Horse
}
-> END
