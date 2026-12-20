// "Find Lilly" dialogue. Write in Inky (https://www.inklestudios.com/ink/) or any text editor.
//
// How the game uses this file:
//  - Each character or clue has a knot (=== name ===). The game jumps to it when the twins
//    talk to that character or pick up that clue.
//  - The game sets the variables below before every conversation.
//  - "# speaker: X" on a line shows X as the speaker. Use the variable names in braces for
//    names that live in content/family.json, so renaming someone is a one-line change.

VAR stage = "intro"
VAR leader = "Amelia"
VAR other = "Twin"
VAR parent_name = "Dad"
VAR parent2_name = "Mom"
VAR neighbor1_name = "Mrs. Rosa"
VAR neighbor2_name = "Mr. Ben"
VAR dog = "Lilly"
VAR cat = "Stormy"

=== intro ===
# speaker: {parent2_name}
{leader}! {other}! Come quick!
# speaker: {parent_name}
Somebody left the back gate open... and {dog} is gone!
# speaker: {other}
Oh no! Where could she be?
# speaker: {parent2_name}
She can't have gone far. Look around for clues, and ask the neighbors.
# speaker: {parent_name}
We'll stay here in case she comes back. Good luck, detectives!
-> END

=== parent ===
{ stage:
- "go_home":
  # speaker: {parent_name}
  You found her!! Bring her inside, quick!
- "done":
  # speaker: {parent_name}
  Best detectives in the whole neighborhood.
- else:
  { shuffle:
  - Keep looking! Follow the sparkly arrow if you get stuck. # speaker: {parent_name}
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
  # speaker: {parent2_name}
  I'm so proud of you two.
- else:
  { shuffle:
  - Check under bushes. {dog} loves hiding spots. # speaker: {parent2_name}
  - The neighbors see everything. Ask them! # speaker: {parent2_name}
  - Stay on the sidewalk and look both ways, detectives. # speaker: {parent2_name}
  }
}
-> END

=== clue_tag ===
# speaker: {leader}
Look! It's {dog}'s collar tag! It must have fallen off.
# speaker: {other}
She went this way. Let's ask {neighbor1_name}. She's always in her garden.
-> END

=== neighbor1 ===
{ stage:
- "ask_neighbor1":
  # speaker: {neighbor1_name}
  Oh, hello girls! Lost your dog?
  # speaker: {neighbor1_name}
  I did see a big golden dog zoom by... chasing a squirrel!
  # speaker: {leader}
  That's {dog}! Which way did she go?
  # speaker: {neighbor1_name}
  Through the wet grass over there. Watch out, it's muddy!
  -> choice
- else:
  { shuffle:
  - My tomatoes are sleeping for the winter. # speaker: {neighbor1_name}
  - Did you know squirrels bury nuts and forget where they put them? # speaker: {neighbor1_name}
  - Say hi to {dog} for me! # speaker: {neighbor1_name}
  }
  -> END
}
= choice
* [Thank you!]
  # speaker: {neighbor1_name}
  Good luck, sweethearts!
* [Do you have any cookies?]
  # speaker: {neighbor1_name}
  Ha! Come back when {dog} is home and I'll bake some.
- -> END

=== clue_prints ===
# speaker: {other}
Paw prints in the mud! Big ones!
# speaker: {leader}
They go toward {neighbor2_name}'s house. Let's ask him!
-> END

=== neighbor2 ===
{ stage:
- "ask_neighbor2":
  # speaker: {neighbor2_name}
  Well, hi there! Did a muddy dog run past? Sure did.
  # speaker: {neighbor2_name}
  She stopped to sniff my mailbox, then ran off with something yellow in her mouth.
  # speaker: {other}
  Her tennis ball! She never goes anywhere without it.
  # speaker: {neighbor2_name}
  Then follow the ball, detectives!
- else:
  { shuffle:
  - Nice day for a walk. # speaker: {neighbor2_name}
  - My cat is scared of {dog}. {dog} is scared of my cat. They're both silly. # speaker: {neighbor2_name}
  - Mail's late again. # speaker: {neighbor2_name}
  }
}
-> END

=== clue_ball ===
# speaker: {leader}
Her tennis ball! It's all slobbery.
# speaker: {cat}
Mrrrow!
# speaker: {other}
{cat}?! What are you doing out here?
# speaker: {leader}
I think {cat} knows where {dog} is. Follow {cat}!
-> END

=== stormy ===
{ shuffle:
- Mrrp! ({cat} looks toward the bushes.) # speaker: {cat}
- Mew. ({cat} flicks her tail at the bushes.) # speaker: {cat}
}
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
Thank you, detectives. You saved the day.
# speaker: {other}
Can we have a snack now?
-> END
