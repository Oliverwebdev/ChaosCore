# ChaosCore effect catalog

<sub>[Deutsch](EFFEKTE.md)</sub>

Every effect that ships with ChaosCore, 401 in total. Generated from the built-in effect lists (`config/actions*.default.json`, Zomboid mod 1.7.1) by `scripts/effects-catalog.mjs`; do not edit by hand.

Prices are the defaults for a medium channel. In the app you can change every price, text and cooldown, turn effects on or off, move effects between channel points and Bits, and build your own effects without code. Twitch allows 50 channel point rewards per channel, so only a selection is on by default; Bits have no such limit.

## Contents

- [Project Zomboid](#project-zomboid)
  - [Channel points](#project-zomboid-channel-points) (184)
  - [Bits ladder](#project-zomboid-bits-ladder) (181)
  - [Hardcore (opt-in, Bits only)](#project-zomboid-hardcore-opt-in-bits-only) (2)
- [Counter-Strike 2](#counter-strike-2)
  - [Channel points](#counter-strike-2-channel-points) (24)
  - [Bits moments](#counter-strike-2-bits-moments) (10)

## Project Zomboid

Every effect either **♥ helps** or **☠ causes chaos**. "On" marks effects that are switched on in a new install ("core" for channel points, because of the 50-slot limit). The stream-check column says whether the stream check may run the effect on a real save (✓) or only in its own test world (test world), because the effect leaves lasting traces.

### Project Zomboid Channel points

184 effects, 20 on by default

#### Healing (3)

| Effect | Price | Type | What happens | On | Stream check |
| --- | --- | --- | --- | --- | --- |
| **First aid** | 400 pts | ♥ help | Stops bleeding, a little health. | core | ✓ |
| **Field surgeon** | 900 pts | ♥ help | All wounds bandaged, fractures splinted, bullets removed. | core | ✓ |
| **Rescue pack** | 1,500 pts | ♥ help | First aid, every wound bandaged, then less panic. | – | ✓ |

#### Dares (14)

| Effect | Price | Type | What happens | On | Stream check |
| --- | --- | --- | --- | --- | --- |
| **Pacifist** | 700 pts | ☠ chaos | Dare: no hits for 60 s. Success: +20 health and water. Failure: panic. | – | ✓ |
| **Stealth mission** | 700 pts | ☠ chaos | Dare: no running for 90 s. Success: chocolate and crisps. Failure: noise. | – | ✓ |
| **Bounty** | 900 pts | ☠ chaos | Dare: 5 zombies in 60 s. Success: bandages and pills. Failure: a noise draws zombies. | – | ✓ |
| **Chaos roulette** | 1,000 pts | ☠ chaos | One of six: ring of fire, invisibility, can rain, turbo zombies, teleport or frying pan. | – | ✓ |
| **Bloodbath bet** | 1,500 pts | ☠ chaos | Dare: 15 zombies in 3 minutes. Success: ammo and a first aid kit. Failure: noise. | – | ✓ |
| **Silent night** | 1,500 pts | ☠ chaos | It turns 11 pm, all lights go out, then no running for 90 s. Success: flashlight and batteries. | – | test world |
| **Boot camp** | 1,800 pts | ☠ chaos | Infinite endurance, 5 zombies, dare: all of them in 75 s. Success: plus a fitness lesson. | – | test world |
| **Gauntlet** | 2,200 pts | ☠ chaos | 6 zombies come from all sides, then the dare: kill 6 in 90 s. Success: first aid kit. | – | ✓ |
| **Ring of Fire** | 3,000 pts | ☠ chaos | A circle of fire around you for 2 minutes. Safe inside, burning outside. Survive! (outdoors only, never near buildings) | – | ✓ |
| **Phoenix** | 3,500 pts | ☠ chaos | The field surgeon patches you up, then you must last 90 seconds in a ring of fire. | – | ✓ |
| **The ring closes in** | 4,000 pts | ☠ chaos | A ring of fire, radius 10, that shrinks to 3 tiles over 2.5 minutes. | – | ✓ |
| **Hell heat** | 4,200 pts | ☠ chaos | 42 °C and a ring of fire for 2 minutes. | – | ✓ |
| **Fire and ice** | 4,500 pts | ☠ chaos | First a blizzard, then a ring of fire. At least it is warm. | – | ✓ |
| **Fire arena** | 5,000 pts | ☠ chaos | Ring of fire for 2 minutes, and 6 zombies come through the flames from outside (mercy rule). | – | ✓ |

#### Gifts (47)

| Effect | Price | Type | What happens | On | Stream check |
| --- | --- | --- | --- | --- | --- |
| **The spoon** | 50 pts | ♥ help | A spoon with your name. As a weapon. Good luck. | – | ✓ |
| **Dog food** | 100 pts | ♥ help | A can of dog food. Better than nothing. | – | ✓ |
| **Bandage from chat** | 150 pts | ♥ help | Two bandages with your name. | core | ✓ |
| **Crisps break** | 150 pts | ♥ help | Two bags of crisps with your name. | – | ✓ |
| **Box of nails** | 150 pts | ♥ help | A box of nails. | – | ✓ |
| **Ration** | 200 pts | ♥ help | A can of food with your name. | core | ✓ |
| **Screwdriver** | 200 pts | ♥ help | A screwdriver with your name. | – | ✓ |
| **Pack of hot dogs** | 250 pts | ♥ help | A pack of hot dogs with your name. | – | ✓ |
| **Six-pack** | 250 pts | ♥ help | A six-pack of beer. Drink at your own risk. | – | ✓ |
| **Two bottles of water** | 250 pts | ♥ help | Two full water bottles with your name. | – | ✓ |
| **Painkillers** | 250 pts | ♥ help | A pack of painkillers. | – | ✓ |
| **Flashlight from chat** | 300 pts | ♥ help | A flashlight with your name. | core | ✓ |
| **Batteries from chat** | 300 pts | ♥ help | Three batteries with your name. | – | ✓ |
| **Saw** | 300 pts | ♥ help | A saw with your name. | – | ✓ |
| **Toilet paper rain** | 300 pts | ♥ help | 15 rolls of toilet paper. The real treasure of the apocalypse. | – | ✓ |
| **Money rain** | 300 pts | ♥ help | 20 bundles of cash rain down. Worthless, but you feel rich. | – | ✓ |
| **Stone age kit** | 400 pts | ♥ help | A crafted spear, a stone and cloth strips. | – | ✓ |
| **Fruit rain** | 450 pts | ♥ help | 10 apples and bananas rain down. Vitamins from chat. | – | ✓ |
| **Fishing kit** | 500 pts | ♥ help | A fishing rod and bait. | – | ✓ |
| **Raining frying pans** | 500 pts | ♥ help | 8 frying pans fall from the sky. Why? Because. | – | ✓ |
| **Dedicated bat** | 600 pts | ♥ help | A baseball bat with your name. | core | ✓ |
| **Fuel can** | 600 pts | ♥ help | A full fuel can. | – | ✓ |
| **Flat tire** | 600 pts | ☠ chaos | A tire of your car (or the nearest) is flat. | – | test world |
| **Ammo** | 600 pts | ♥ help | A box of 9 mm rounds and a box of shotgun shells. | – | ✓ |
| **Car alarm** | 600 pts | ☠ chaos | The alarm of your car (or the nearest) goes off (mercy rule). | – | test world |
| **Lucky bag** | 600 pts | ♥ help | One of three gifts: ammo rain, fruit rain or a first aid kit. | – | ✓ |
| **Dedicated backpack** | 700 pts | ♥ help | A big backpack with your name. | – | ✓ |
| **Toolbox** | 800 pts | ♥ help | Hammer, saw and nails. | – | ✓ |
| **Empty tank** | 800 pts | ☠ chaos | The tank of your car (or the nearest) is empty. | – | test world |
| **Fill her up** | 800 pts | ♥ help | The tank of your car (or the nearest) gets filled. | – | test world |
| **Can rain** | 800 pts | ♥ help | 12 tins rain down around you. | – | ✓ |
| **Barricade kit** | 900 pts | ♥ help | Hammer, nails and three planks. | – | ✓ |
| **Party rain** | 900 pts | ☠ chaos | Beer rains from the sky, and every TV and radio turns on loudly. | – | test world |
| **Key ring** | 1,000 pts | ♥ help | Keys for up to 3 cars nearby. | – | test world |
| **Engine trouble** | 1,000 pts | ☠ chaos | The engine of your car (or the nearest) loses 35 condition points (never below 10). | – | test world |
| **Sledgehammer** | 1,200 pts | ♥ help | A sledgehammer with your name – for walls and zombies. | – | ✓ |
| **Car trouble** | 1,200 pts | ☠ chaos | First a flat tire, then the tank is empty. | – | test world |
| **Molotov cocktails** | 1,200 pts | ♥ help | Two Molotov cocktails and a lighter. The streamer throws them. | – | ✓ |
| **Pit stop** | 1,200 pts | ♥ help | Every part of your car (or the nearest within 15 tiles) is fixed. | – | test world |
| **Dedicated axe** | 1,500 pts | ♥ help | An axe with your name. | core | ✓ |
| **Military backpack** | 1,500 pts | ♥ help | A large military backpack with your name. | – | ✓ |
| **Ammo rain** | 1,800 pts | ♥ help | 6 boxes of ammo fall around you. | – | ✓ |
| **Medical supply drop** | 2,000 pts | ♥ help | A crate with a first aid kit, antibiotics, a splint, vitamins and alcohol wipes lands nearby. | – | ✓ |
| **Supply drop** | 2,500 pts | ♥ help | Food, water and medicine land a short walk away. | – | ✓ |
| **Katana** | 3,000 pts | ♥ help | A katana with your name. Rare and strong. | – | ✓ |
| **Military supply drop** | 3,000 pts | ♥ help | Backpack, armored vest, boots, ammo and canned food land nearby. | – | ✓ |
| **Getaway car** | 5,000 pts | ♥ help | A car with some fuel nearby. | – | ✓ |

#### Zombies (29)

| Effect | Price | Type | What happens | On | Stream check |
| --- | --- | --- | --- | --- | --- |
| **Make noise** | 300 pts | ☠ chaos | A loud crash at the character draws zombies. | core | ✓ |
| **Visitors from behind** | 600 pts | ☠ chaos | 3 zombies behind you. | core | ✓ |
| **Skeleton party** | 600 pts | ☠ chaos | Zombies nearby turn into skeletons. | – | test world |
| **Everyone's a cop** | 600 pts | ☠ chaos | Zombies nearby wear police uniforms. | – | test world |
| **Decoy** | 700 pts | ♥ help | Loud noise far away – zombies wander off. | – | ✓ |
| **Snack zombies** | 800 pts | ♥ help | For 2 minutes killed zombies drop food. | – | ✓ |
| **Piñata zombies** | 900 pts | ♥ help | For 60 seconds killed zombies drop sweets, bandages or ammo. | – | ✓ |
| **Strike!** | 900 pts | ♥ help | Every zombie within 10 tiles falls over. | – | ✓ |
| **Siren** | 1,000 pts | ☠ chaos | A loud alarm in a wide radius. | core | ✓ |
| **Scream in the house** | 1,000 pts | ☠ chaos | A crash from the next building – zombies are waiting. | – | ✓ |
| **Shoo** | 1,000 pts | ♥ help | Zombies nearby turn and walk away. | – | ✓ |
| **Police patrol** | 1,200 pts | ☠ chaos | 4 zombies in police uniform. | – | ✓ |
| **Crawlers** | 1,200 pts | ☠ chaos | 3 crawling zombies on the ground nearby. | – | ✓ |
| **Freeze!** | 1,200 pts | ♥ help | For 15 seconds every zombie nearby stands still. | – | ✓ |
| **Hivemind** | 1,200 pts | ☠ chaos | For 2 minutes: if one zombie sees you, all nearby know. | – | ✓ |
| **Slow-motion zombies** | 1,200 pts | ♥ help | For 45 seconds every zombie within 30 tiles shambles very slowly. | – | ✓ |
| **The dead wake up** | 1,300 pts | ☠ chaos | Sitting zombies nearby – they are about to get up. | – | ✓ |
| **Small horde** | 1,500 pts | ☠ chaos | 8 zombies behind you. | – | ✓ |
| **Clown parade** | 1,500 pts | ☠ chaos | 6 zombies in clown costumes. | – | ✓ |
| **One hit is enough** | 1,500 pts | ♥ help | For 60 seconds every zombie drops after one hit. | – | ✓ |
| **They smell you** | 1,500 pts | ☠ chaos | For 60 seconds every zombie nearby heads straight for you. | – | ✓ |
| **Zombie hydra** | 1,800 pts | ☠ chaos | For 90 seconds every killed zombie comes back as a clone (at most 10). | – | ✓ |
| **Sprinters** | 1,800 pts | ☠ chaos | 3 sprinting zombies behind you. | – | ✓ |
| **Zombie rain** | 2,000 pts | ☠ chaos | 8 zombies show up around you over 20 seconds. | – | ✓ |
| **They are all coming** | 2,000 pts | ☠ chaos | A loud bang lures zombies from far away, then five stand around you (mercy rule). | – | ✓ |
| **Turbo zombies** | 2,200 pts | ☠ chaos | For 30 seconds every zombie within 25 tiles sprints (mercy rule). | – | ✓ |
| **Horde** | 2,500 pts | ☠ chaos | 10 zombies from two sides. | core | ✓ |
| **Helicopter** | 4,000 pts | ☠ chaos | The helicopter event – drags zombies along. | – | ✓ |
| **Last chance** | 5,000 pts | ☠ chaos | Instead of instant death: three waves from changing directions. Survival is possible. | – | ✓ |

#### Body (58)

| Effect | Price | Type | What happens | On | Stream check |
| --- | --- | --- | --- | --- | --- |
| **Sip of water** | 150 pts | ♥ help | Thirst drops a lot. | core | ✓ |
| **Deep breath** | 200 pts | ♥ help | Panic and stress drop. | core | ✓ |
| **Smoke break** | 200 pts | ♥ help | Nicotine withdrawal gone, less stress. | – | ✓ |
| **Munchies** | 200 pts | ☠ chaos | Hunger rises. | core | ✓ |
| **Tips from chat** | 200 pts | ♥ help | For 30 seconds the character shares clever game tips. | – | ✓ |
| **Coffee from chat** | 250 pts | ♥ help | Fatigue drops. | core | ✓ |
| **Dry clothes** | 250 pts | ♥ help | Wetness gone, less discomfort. | – | ✓ |
| **Good mood package** | 250 pts | ♥ help | Sadness and boredom drop. | – | ✓ |
| **Shot from chat** | 300 pts | ♥ help | Less pain, but a bit tipsy. | – | ✓ |
| **Leaden fatigue** | 300 pts | ☠ chaos | Fatigue rises. | core | ✓ |
| **Sneezing fit** | 300 pts | ☠ chaos | The character sneezes right now – loudly. | core | ✓ |
| **Announcement** | 300 pts | ☠ chaos | The character shouts “OVER HERE!”. | – | ✓ |
| **New haircut** | 300 pts | ☠ chaos | Chat gives the character a new haircut. | – | test world |
| **No watch** | 300 pts | ☠ chaos | The watch lies on the floor. | – | test world |
| **Gloom** | 300 pts | ☠ chaos | The character gets sad and bored. | – | ✓ |
| **Dry mouth** | 300 pts | ☠ chaos | The character is suddenly very thirsty. | – | ✓ |
| **No hat** | 300 pts | ☠ chaos | The hat or helmet lies on the floor. | – | test world |
| **Adrenaline** | 400 pts | ♥ help | Endurance full, panic drops. | – | ✓ |
| **Home remedy** | 400 pts | ♥ help | Cold gone, no more sneezing. | – | ✓ |
| **Butterfingers** | 400 pts | ☠ chaos | The weapon drops from the hand. | – | ✓ |
| **Dead battery** | 400 pts | ☠ chaos | The flashlight is dead. | – | ✓ |
| **Wet socks** | 400 pts | ☠ chaos | Wetness and discomfort rise. | – | ✓ |
| **Coughing fit** | 400 pts | ☠ chaos | 60 seconds of coughing – draws zombies. | – | ✓ |
| **Sneak mode** | 400 pts | ☠ chaos | 30 seconds of forced sneaking. | – | ✓ |
| **Pants down** | 400 pts | ☠ chaos | The pants lie on the floor. | – | test world |
| **No gloves** | 400 pts | ☠ chaos | The gloves lie on the floor. | – | test world |
| **Full and happy** | 400 pts | ♥ help | Hunger and thirst drop. | – | ✓ |
| **Hiccups** | 400 pts | ☠ chaos | 45 seconds of hiccups. Loud. The zombies are listening. | – | ✓ |
| **Tripwire** | 500 pts | ☠ chaos | The character stumbles (not with zombies right next to it). | – | ✓ |
| **Scratch** | 500 pts | ☠ chaos | A light scratch, never infected. | core | ✓ |
| **Blunt blade** | 500 pts | ☠ chaos | The weapon in hand loses half its condition. | – | ✓ |
| **Panic attack** | 500 pts | ☠ chaos | Panic and stress to the max. | – | ✓ |
| **Second wind** | 500 pts | ♥ help | Infinite endurance for 60 seconds. | – | ✓ |
| **No shoes** | 500 pts | ☠ chaos | The shoes lie on the floor, broken glass next to them. | – | test world |
| **No sprint** | 500 pts | ☠ chaos | No running or jumping for 60 seconds. | – | ✓ |
| **Drunk** | 500 pts | ☠ chaos | The character is suddenly drunk. | – | ✓ |
| **Long day** | 500 pts | ☠ chaos | Hunger and fatigue rise. | – | ✓ |
| **Hangover** | 600 pts | ☠ chaos | Drunk and a little sick. | – | ✓ |
| **Cold** | 600 pts | ☠ chaos | A cold with sneezing and coughing – every sneeze can draw zombies. | – | ✓ |
| **Spoiled food** | 700 pts | ☠ chaos | Mild food poisoning (never dangerous). | – | ✓ |
| **Blacksmith** | 700 pts | ♥ help | Every weapon in the inventory gets repaired. | – | ✓ |
| **Can't stop shouting** | 700 pts | ☠ chaos | For 30 seconds the character keeps shouting. | – | ✓ |
| **Plunger knight** | 700 pts | ☠ chaos | 40 seconds with only a plunger or rolling pin (mercy rule). | – | ✓ |
| **Butterfingers curse** | 700 pts | ☠ chaos | For 60 seconds the weapon keeps slipping out of your hand (mercy rule). | – | ✓ |
| **Brute force** | 800 pts | ♥ help | For 60 seconds your hits knock zombies down. | – | ✓ |
| **Mirror damage** | 800 pts | ☠ chaos | For 30 seconds each of your hits hurts you too. | – | ✓ |
| **Frying pan duel** | 800 pts | ☠ chaos | 45 seconds with nothing but a frying pan. Then your own weapon is back (mercy rule). | – | ✓ |
| **Elephant steps** | 800 pts | ☠ chaos | For 60 seconds every step is loud and draws zombies (mercy rule). | – | ✓ |
| **All patched up** | 900 pts | ♥ help | Every wound gets bandaged. | – | ✓ |
| **Move or bleed** | 900 pts | ☠ chaos | For 20 seconds standing still costs health. | – | ✓ |
| **Wobbly legs** | 900 pts | ☠ chaos | The character stumbles three times in a row (never with zombies right next to it). | – | ✓ |
| **Spoon only** | 1,000 pts | ☠ chaos | 30 seconds armed with nothing but a spoon (mercy rule). | – | ✓ |
| **Invisibility cloak** | 1,800 pts | ♥ help | For 30 seconds zombies cannot see the character. | – | ✓ |
| **Fake bite** | 2,000 pts | ☠ chaos | A bite wound and infection fear – after a few minutes: just a scratch. | core | ✓ |
| **Invincible** | 2,500 pts | ♥ help | For 20 seconds nothing can hurt the character. | – | ✓ |
| **Trial by fate** | 2,500 pts | ☠ chaos | 50/50: 20 seconds invincible – or 20 seconds of turbo zombies. | – | ✓ |
| **Microsleep** | 3,000 pts | ☠ chaos | The character dozes off (only without zombies nearby). | – | ✓ |
| **Deal with the devil** | 3,000 pts | ☠ chaos | First 20 seconds invincible, then for 60 seconds every killed zombie comes back as a clone. | – | ✓ |

#### World (31)

| Effect | Price | Type | What happens | On | Stream check |
| --- | --- | --- | --- | --- | --- |
| **Campfire** | 400 pts | ♥ help | A burning campfire next to you (outdoors only). | – | test world |
| **TV on** | 400 pts | ☠ chaos | Every TV and radio nearby turns on loudly. | – | test world |
| **Lights out** | 500 pts | ☠ chaos | Lights nearby go out. | – | test world |
| **Sea of glass** | 500 pts | ☠ chaos | Up to 12 tiles around you are covered in broken glass (mercy rule). Wearing shoes? | – | test world |
| **Unlocked** | 600 pts | ♥ help | Doors nearby are unlocked. | – | test world |
| **Doors open** | 600 pts | ☠ chaos | Doors and windows nearby swing open. | – | test world |
| **Rewind** | 600 pts | ☠ chaos | Remembers your spot. In 30 seconds you get pulled back there, wherever you are. | – | ✓ |
| **Shattered** | 700 pts | ☠ chaos | Windows nearby shatter – loud, and the base is open. | – | test world |
| **Good morning** | 700 pts | ♥ help | The clock jumps to 8 am, fatigue drops. | – | ✓ |
| **Fireworks** | 700 pts | ♥ help | 6 rockets go off 20 tiles away. The zombies look and walk away from you. | – | ✓ |
| **Fair weather** | 800 pts | ♥ help | Storm, rain and fog end. | – | ✓ |
| **Burglar alarm** | 900 pts | ☠ chaos | The nearest house alarm goes off. | – | test world |
| **Teleport mishap** | 900 pts | ☠ chaos | The character jumps 6–15 tiles to a free spot. Never into a strange house (mercy rule). | – | ✓ |
| **Time travel** | 900 pts | ☠ chaos | The clock jumps to 3 am, and in 25 seconds you get pulled back to this spot. | – | ✓ |
| **Midnight** | 1,000 pts | ☠ chaos | The clock jumps to midnight. | core | ✓ |
| **Magic trick** | 1,100 pts | ☠ chaos | Ta-da! The character vanishes and reappears elsewhere, and the zombies around are suddenly skeletons. | – | test world |
| **Daylight** | 1,200 pts | ♥ help | The clock jumps to 8 in the morning. | – | ✓ |
| **Thick fog** | 1,200 pts | ☠ chaos | Thick fog for 5 minutes. | – | ✓ |
| **Fake exit** | 1,300 pts | ☠ chaos | Teleport to a free spot – and 4 zombies are already waiting (mercy rule). | – | ✓ |
| **Night blackout** | 1,400 pts | ☠ chaos | It turns 10 pm, then the lights nearby go out. | – | test world |
| **Bouncy ball** | 1,400 pts | ☠ chaos | Three teleport jumps in a row, every 4 seconds. | – | ✓ |
| **Thunderstorm** | 1,500 pts | ☠ chaos | A thunderstorm with rain. | – | ✓ |
| **Emergency exit** | 1,500 pts | ♥ help | The character jumps 12–25 tiles to a spot without zombies. Works even when things are tight. | – | ✓ |
| **Night hunt** | 1,600 pts | ☠ chaos | It turns 11 pm, then three zombies come looking for you (mercy rule). | – | ✓ |
| **Zombie disco** | 1,600 pts | ☠ chaos | Lights out, TVs and radios on, and the zombies around wear clown outfits. | – | test world |
| **Heat wave** | 1,800 pts | ☠ chaos | 40 °C for 10 minutes – thirst and sweat. | – | ✓ |
| **Lightning strike** | 1,800 pts | ☠ chaos | Lightning strikes nearby. | – | ✓ |
| **Insanity** | 1,800 pts | ☠ chaos | Thick fog, then zombies come looking for you (mercy rule). | – | ✓ |
| **Fire!** | 2,500 pts | ☠ chaos | Fire 10–15 tiles away, never on you or in a building. | – | ✓ |
| **Blizzard** | 3,000 pts | ☠ chaos | A snowstorm, temperature drops. | – | ✓ |
| **Doomsday** | 4,500 pts | ☠ chaos | Midnight, a thunderstorm, and then 6 zombies show up around you one by one (mercy rule). | – | ✓ |

#### Show (2)

| Effect | Price | Type | What happens | On | Stream check |
| --- | --- | --- | --- | --- | --- |
| **Lesson** | 1,000 pts | ♥ help | Experience in a skill (default: carpentry). | – | test world |
| **Morning workout** | 1,000 pts | ♥ help | The character gets fitness experience. | – | test world |

[↑ Contents](#contents)

### Project Zomboid Bits ladder

181 effects, 181 on by default

#### Healing (3)

| Effect | Price | Type | What happens | On | Stream check |
| --- | --- | --- | --- | --- | --- |
| **First aid** | 400 Bits | ♥ help | Stops bleeding, a little health. | ✓ | ✓ |
| **Field surgeon** | 800 Bits | ♥ help | All wounds bandaged, fractures splinted, bullets removed. | ✓ | ✓ |
| **Rescue pack** | 900 Bits | ♥ help | First aid, every wound bandaged, then less panic. | ✓ | ✓ |

#### Dares (13)

| Effect | Price | Type | What happens | On | Stream check |
| --- | --- | --- | --- | --- | --- |
| **Pacifist** | 375 Bits | ☠ chaos | Dare: no hits for 60 s. Success: +20 health and water. Failure: panic. | ✓ | ✓ |
| **Stealth mission** | 390 Bits | ☠ chaos | Dare: no running for 90 s. Success: chocolate and crisps. Failure: noise. | ✓ | ✓ |
| **Bounty** | 450 Bits | ☠ chaos | Dare: 5 zombies in 60 s. Success: bandages and pills. Failure: a noise draws zombies. | ✓ | ✓ |
| **Bloodbath bet** | 900 Bits | ☠ chaos | Dare: 15 zombies in 3 minutes. Success: ammo and a first aid kit. Failure: noise. | ✓ | ✓ |
| **Silent night** | 950 Bits | ☠ chaos | It turns 11 pm, all lights go out, then no running for 90 s. Success: flashlight and batteries. | ✓ | test world |
| **Boot camp** | 1,150 Bits | ☠ chaos | Infinite endurance, 5 zombies, dare: all of them in 75 s. Success: plus a fitness lesson. | ✓ | test world |
| **Gauntlet** | 1,450 Bits | ☠ chaos | 6 zombies come from all sides, then the dare: kill 6 in 90 s. Success: first aid kit. | ✓ | ✓ |
| **Ring of Fire** | 2,750 Bits | ☠ chaos | A circle of fire around you for 2 minutes. Safe inside, burning outside. Survive! (outdoors only, never near buildings) | ✓ | ✓ |
| **Phoenix** | 3,100 Bits | ☠ chaos | The field surgeon patches you up, then you must last 90 seconds in a ring of fire. | ✓ | ✓ |
| **The ring closes in** | 3,250 Bits | ☠ chaos | A ring of fire, radius 10, that shrinks to 3 tiles over 2.5 minutes. | ✓ | ✓ |
| **Hell heat** | 3,600 Bits | ☠ chaos | 42 °C and a ring of fire for 2 minutes. | ✓ | ✓ |
| **Fire and ice** | 3,750 Bits | ☠ chaos | First a blizzard, then a ring of fire. At least it is warm. | ✓ | ✓ |
| **Fire arena** | 4,500 Bits | ☠ chaos | Ring of fire for 2 minutes, and 6 zombies come through the flames from outside (mercy rule). | ✓ | ✓ |

#### Gifts (46)

| Effect | Price | Type | What happens | On | Stream check |
| --- | --- | --- | --- | --- | --- |
| **Bandage from chat** | 100 Bits | ♥ help | Two bandages with your name. | ✓ | ✓ |
| **Crisps break** | 100 Bits | ♥ help | Two bags of crisps with your name. | ✓ | ✓ |
| **Dog food** | 100 Bits | ♥ help | A can of dog food. Better than nothing. | ✓ | ✓ |
| **Box of nails** | 100 Bits | ♥ help | A box of nails. | ✓ | ✓ |
| **The spoon** | 100 Bits | ♥ help | A spoon with your name. As a weapon. Good luck. | ✓ | ✓ |
| **Toilet paper rain** | 115 Bits | ♥ help | 15 rolls of toilet paper. The real treasure of the apocalypse. | ✓ | ✓ |
| **Screwdriver** | 120 Bits | ♥ help | A screwdriver with your name. | ✓ | ✓ |
| **Money rain** | 130 Bits | ♥ help | 20 bundles of cash rain down. Worthless, but you feel rich. | ✓ | ✓ |
| **Ration** | 150 Bits | ♥ help | A can of food with your name. | ✓ | ✓ |
| **Batteries from chat** | 150 Bits | ♥ help | Three batteries with your name. | ✓ | ✓ |
| **Pack of hot dogs** | 150 Bits | ♥ help | A pack of hot dogs with your name. | ✓ | ✓ |
| **Six-pack** | 150 Bits | ♥ help | A six-pack of beer. Drink at your own risk. | ✓ | ✓ |
| **Two bottles of water** | 150 Bits | ♥ help | Two full water bottles with your name. | ✓ | ✓ |
| **Painkillers** | 150 Bits | ♥ help | A pack of painkillers. | ✓ | ✓ |
| **Fruit rain** | 160 Bits | ♥ help | 10 apples and bananas rain down. Vitamins from chat. | ✓ | ✓ |
| **Raining frying pans** | 170 Bits | ♥ help | 8 frying pans fall from the sky. Why? Because. | ✓ | ✓ |
| **Saw** | 175 Bits | ♥ help | A saw with your name. | ✓ | ✓ |
| **Stone age kit** | 250 Bits | ♥ help | A crafted spear, a stone and cloth strips. | ✓ | ✓ |
| **Can rain** | 260 Bits | ♥ help | 12 tins rain down around you. | ✓ | ✓ |
| **Flashlight from chat** | 300 Bits | ♥ help | A flashlight with your name. | ✓ | ✓ |
| **Fishing kit** | 300 Bits | ♥ help | A fishing rod and bait. | ✓ | ✓ |
| **Flat tire** | 340 Bits | ☠ chaos | A tire of your car (or the nearest) is flat. | ✓ | test world |
| **Ammo** | 350 Bits | ♥ help | A box of 9 mm rounds and a box of shotgun shells. | ✓ | ✓ |
| **Car alarm** | 365 Bits | ☠ chaos | The alarm of your car (or the nearest) goes off (mercy rule). | ✓ | test world |
| **Party rain** | 410 Bits | ☠ chaos | Beer rains from the sky, and every TV and radio turns on loudly. | ✓ | test world |
| **Fill her up** | 450 Bits | ♥ help | The tank of your car (or the nearest) gets filled. | ✓ | test world |
| **Dedicated bat** | 500 Bits | ♥ help | A baseball bat with your name. | ✓ | ✓ |
| **Barricade kit** | 500 Bits | ♥ help | Hammer, nails and three planks. | ✓ | ✓ |
| **Fuel can** | 550 Bits | ♥ help | A full fuel can. | ✓ | ✓ |
| **Dedicated backpack** | 600 Bits | ♥ help | A big backpack with your name. | ✓ | ✓ |
| **Engine trouble** | 600 Bits | ☠ chaos | The engine of your car (or the nearest) loses 35 condition points (never below 10). | ✓ | test world |
| **Empty tank** | 675 Bits | ☠ chaos | The tank of your car (or the nearest) is empty. | ✓ | test world |
| **Toolbox** | 700 Bits | ♥ help | Hammer, saw and nails. | ✓ | ✓ |
| **Sledgehammer** | 700 Bits | ♥ help | A sledgehammer with your name – for walls and zombies. | ✓ | ✓ |
| **Car trouble** | 700 Bits | ☠ chaos | First a flat tire, then the tank is empty. | ✓ | test world |
| **Molotov cocktails** | 700 Bits | ♥ help | Two Molotov cocktails and a lighter. The streamer throws them. | ✓ | ✓ |
| **Pit stop** | 760 Bits | ♥ help | Every part of your car (or the nearest within 15 tiles) is fixed. | ✓ | test world |
| **Military backpack** | 900 Bits | ♥ help | A large military backpack with your name. | ✓ | ✓ |
| **Key ring** | 1,050 Bits | ♥ help | Keys for up to 3 cars nearby. | ✓ | test world |
| **Ammo rain** | 1,125 Bits | ♥ help | 6 boxes of ammo fall around you. | ✓ | ✓ |
| **Dedicated axe** | 1,200 Bits | ♥ help | An axe with your name. | ✓ | ✓ |
| **Medical supply drop** | 1,250 Bits | ♥ help | A crate with a first aid kit, antibiotics, a splint, vitamins and alcohol wipes lands nearby. | ✓ | ✓ |
| **Supply drop** | 1,500 Bits | ♥ help | Food, water and medicine land a short walk away. | ✓ | ✓ |
| **Katana** | 1,750 Bits | ♥ help | A katana with your name. Rare and strong. | ✓ | ✓ |
| **Military supply drop** | 1,750 Bits | ♥ help | Backpack, armored vest, boots, ammo and canned food land nearby. | ✓ | ✓ |
| **Getaway car** | 2,500 Bits | ♥ help | A car with some fuel nearby. | ✓ | ✓ |

#### Zombies (29)

| Effect | Price | Type | What happens | On | Stream check |
| --- | --- | --- | --- | --- | --- |
| **Make noise** | 200 Bits | ☠ chaos | A loud crash at the character draws zombies. | ✓ | ✓ |
| **Skeleton party** | 460 Bits | ☠ chaos | Zombies nearby turn into skeletons. | ✓ | test world |
| **Everyone's a cop** | 470 Bits | ☠ chaos | Zombies nearby wear police uniforms. | ✓ | test world |
| **Visitors from behind** | 500 Bits | ☠ chaos | 3 zombies behind you. | ✓ | ✓ |
| **Piñata zombies** | 560 Bits | ♥ help | For 60 seconds killed zombies drop sweets, bandages or ammo. | ✓ | ✓ |
| **Strike!** | 590 Bits | ♥ help | Every zombie within 10 tiles falls over. | ✓ | ✓ |
| **Decoy** | 650 Bits | ♥ help | Loud noise far away – zombies wander off. | ✓ | ✓ |
| **Siren** | 650 Bits | ☠ chaos | A loud alarm in a wide radius. | ✓ | ✓ |
| **Snack zombies** | 675 Bits | ♥ help | For 2 minutes killed zombies drop food. | ✓ | ✓ |
| **Scream in the house** | 700 Bits | ☠ chaos | A crash from the next building – zombies are waiting. | ✓ | ✓ |
| **Slow-motion zombies** | 790 Bits | ♥ help | For 45 seconds every zombie within 30 tiles shambles very slowly. | ✓ | ✓ |
| **Police patrol** | 800 Bits | ☠ chaos | 4 zombies in police uniform. | ✓ | ✓ |
| **Crawlers** | 850 Bits | ☠ chaos | 3 crawling zombies on the ground nearby. | ✓ | ✓ |
| **Shoo** | 850 Bits | ♥ help | Zombies nearby turn and walk away. | ✓ | ✓ |
| **The dead wake up** | 900 Bits | ☠ chaos | Sitting zombies nearby – they are about to get up. | ✓ | ✓ |
| **Hivemind** | 950 Bits | ☠ chaos | For 2 minutes: if one zombie sees you, all nearby know. | ✓ | ✓ |
| **Small horde** | 1,100 Bits | ☠ chaos | 8 zombies behind you. | ✓ | ✓ |
| **Freeze!** | 1,100 Bits | ♥ help | For 15 seconds every zombie nearby stands still. | ✓ | ✓ |
| **They smell you** | 1,150 Bits | ☠ chaos | For 60 seconds every zombie nearby heads straight for you. | ✓ | ✓ |
| **Clown parade** | 1,200 Bits | ☠ chaos | 6 zombies in clown costumes. | ✓ | ✓ |
| **They are all coming** | 1,250 Bits | ☠ chaos | A loud bang lures zombies from far away, then five stand around you (mercy rule). | ✓ | ✓ |
| **One hit is enough** | 1,300 Bits | ♥ help | For 60 seconds every zombie drops after one hit. | ✓ | ✓ |
| **Zombie hydra** | 1,350 Bits | ☠ chaos | For 90 seconds every killed zombie comes back as a clone (at most 10). | ✓ | ✓ |
| **Sprinters** | 1,450 Bits | ☠ chaos | 3 sprinting zombies behind you. | ✓ | ✓ |
| **Turbo zombies** | 1,550 Bits | ☠ chaos | For 30 seconds every zombie within 25 tiles sprints (mercy rule). | ✓ | ✓ |
| **Zombie rain** | 1,600 Bits | ☠ chaos | 8 zombies show up around you over 20 seconds. | ✓ | ✓ |
| **Horde** | 2,000 Bits | ☠ chaos | 10 zombies from two sides. | ✓ | ✓ |
| **Helicopter** | 3,000 Bits | ☠ chaos | The helicopter event – drags zombies along. | ✓ | ✓ |
| **Last chance** | 5,000 Bits | ☠ chaos | Instead of instant death: three waves from changing directions. Survival is possible. | ✓ | ✓ |

#### Body (57)

| Effect | Price | Type | What happens | On | Stream check |
| --- | --- | --- | --- | --- | --- |
| **Munchies** | 100 Bits | ☠ chaos | Hunger rises. | ✓ | ✓ |
| **Tips from chat** | 110 Bits | ♥ help | For 30 seconds the character shares clever game tips. | ✓ | ✓ |
| **Sip of water** | 120 Bits | ♥ help | Thirst drops a lot. | ✓ | ✓ |
| **Leaden fatigue** | 120 Bits | ☠ chaos | Fatigue rises. | ✓ | ✓ |
| **New haircut** | 140 Bits | ☠ chaos | Chat gives the character a new haircut. | ✓ | test world |
| **Sneezing fit** | 150 Bits | ☠ chaos | The character sneezes right now – loudly. | ✓ | ✓ |
| **Coughing fit** | 160 Bits | ☠ chaos | 60 seconds of coughing – draws zombies. | ✓ | ✓ |
| **Deep breath** | 175 Bits | ♥ help | Panic and stress drop. | ✓ | ✓ |
| **Announcement** | 175 Bits | ☠ chaos | The character shouts “OVER HERE!”. | ✓ | ✓ |
| **Hiccups** | 185 Bits | ☠ chaos | 45 seconds of hiccups. Loud. The zombies are listening. | ✓ | ✓ |
| **Sneak mode** | 190 Bits | ☠ chaos | 30 seconds of forced sneaking. | ✓ | ✓ |
| **Smoke break** | 200 Bits | ♥ help | Nicotine withdrawal gone, less stress. | ✓ | ✓ |
| **No watch** | 200 Bits | ☠ chaos | The watch lies on the floor. | ✓ | test world |
| **Gloom** | 200 Bits | ☠ chaos | The character gets sad and bored. | ✓ | ✓ |
| **Dry mouth** | 200 Bits | ☠ chaos | The character is suddenly very thirsty. | ✓ | ✓ |
| **No hat** | 200 Bits | ☠ chaos | The hat or helmet lies on the floor. | ✓ | test world |
| **Coffee from chat** | 225 Bits | ♥ help | Fatigue drops. | ✓ | ✓ |
| **Butterfingers** | 225 Bits | ☠ chaos | The weapon drops from the hand. | ✓ | ✓ |
| **Pants down** | 240 Bits | ☠ chaos | The pants lie on the floor. | ✓ | test world |
| **Dry clothes** | 250 Bits | ♥ help | Wetness gone, less discomfort. | ✓ | ✓ |
| **Dead battery** | 250 Bits | ☠ chaos | The flashlight is dead. | ✓ | ✓ |
| **No gloves** | 250 Bits | ☠ chaos | The gloves lie on the floor. | ✓ | test world |
| **Full and happy** | 250 Bits | ♥ help | Hunger and thirst drop. | ✓ | ✓ |
| **Good mood package** | 275 Bits | ♥ help | Sadness and boredom drop. | ✓ | ✓ |
| **Wet socks** | 275 Bits | ☠ chaos | Wetness and discomfort rise. | ✓ | ✓ |
| **Tripwire** | 300 Bits | ☠ chaos | The character stumbles (not with zombies right next to it). | ✓ | ✓ |
| **Drunk** | 300 Bits | ☠ chaos | The character is suddenly drunk. | ✓ | ✓ |
| **Long day** | 300 Bits | ☠ chaos | Hunger and fatigue rise. | ✓ | ✓ |
| **No shoes** | 310 Bits | ☠ chaos | The shoes lie on the floor, broken glass next to them. | ✓ | test world |
| **Shot from chat** | 325 Bits | ♥ help | Less pain, but a bit tipsy. | ✓ | ✓ |
| **Scratch** | 325 Bits | ☠ chaos | A light scratch, never infected. | ✓ | ✓ |
| **Butterfingers curse** | 330 Bits | ☠ chaos | For 60 seconds the weapon keeps slipping out of your hand (mercy rule). | ✓ | ✓ |
| **Adrenaline** | 350 Bits | ♥ help | Endurance full, panic drops. | ✓ | ✓ |
| **Blunt blade** | 350 Bits | ☠ chaos | The weapon in hand loses half its condition. | ✓ | ✓ |
| **No sprint** | 360 Bits | ☠ chaos | No running or jumping for 60 seconds. | ✓ | ✓ |
| **Panic attack** | 375 Bits | ☠ chaos | Panic and stress to the max. | ✓ | ✓ |
| **Second wind** | 375 Bits | ♥ help | Infinite endurance for 60 seconds. | ✓ | ✓ |
| **Hangover** | 400 Bits | ☠ chaos | Drunk and a little sick. | ✓ | ✓ |
| **Plunger knight** | 420 Bits | ☠ chaos | 40 seconds with only a plunger or rolling pin (mercy rule). | ✓ | ✓ |
| **Home remedy** | 450 Bits | ♥ help | Cold gone, no more sneezing. | ✓ | ✓ |
| **Cold** | 450 Bits | ☠ chaos | A cold with sneezing and coughing – every sneeze can draw zombies. | ✓ | ✓ |
| **Frying pan duel** | 480 Bits | ☠ chaos | 45 seconds with nothing but a frying pan. Then your own weapon is back (mercy rule). | ✓ | ✓ |
| **Elephant steps** | 520 Bits | ☠ chaos | For 60 seconds every step is loud and draws zombies (mercy rule). | ✓ | ✓ |
| **Can't stop shouting** | 525 Bits | ☠ chaos | For 30 seconds the character keeps shouting. | ✓ | ✓ |
| **Spoiled food** | 550 Bits | ☠ chaos | Mild food poisoning (never dangerous). | ✓ | ✓ |
| **Wobbly legs** | 550 Bits | ☠ chaos | The character stumbles three times in a row (never with zombies right next to it). | ✓ | ✓ |
| **Blacksmith** | 625 Bits | ♥ help | Every weapon in the inventory gets repaired. | ✓ | ✓ |
| **Spoon only** | 640 Bits | ☠ chaos | 30 seconds armed with nothing but a spoon (mercy rule). | ✓ | ✓ |
| **Brute force** | 725 Bits | ♥ help | For 60 seconds your hits knock zombies down. | ✓ | ✓ |
| **Mirror damage** | 725 Bits | ☠ chaos | For 30 seconds each of your hits hurts you too. | ✓ | ✓ |
| **Move or bleed** | 775 Bits | ☠ chaos | For 20 seconds standing still costs health. | ✓ | ✓ |
| **All patched up** | 950 Bits | ♥ help | Every wound gets bandaged. | ✓ | ✓ |
| **Invisibility cloak** | 1,225 Bits | ♥ help | For 30 seconds zombies cannot see the character. | ✓ | ✓ |
| **Fake bite** | 1,500 Bits | ☠ chaos | A bite wound and infection fear – after a few minutes: just a scratch. | ✓ | ✓ |
| **Invincible** | 1,650 Bits | ♥ help | For 20 seconds nothing can hurt the character. | ✓ | ✓ |
| **Deal with the devil** | 2,100 Bits | ☠ chaos | First 20 seconds invincible, then for 60 seconds every killed zombie comes back as a clone. | ✓ | ✓ |
| **Microsleep** | 2,500 Bits | ☠ chaos | The character dozes off (only without zombies nearby). | ✓ | ✓ |

#### World (31)

| Effect | Price | Type | What happens | On | Stream check |
| --- | --- | --- | --- | --- | --- |
| **Campfire** | 210 Bits | ♥ help | A burning campfire next to you (outdoors only). | ✓ | test world |
| **TV on** | 210 Bits | ☠ chaos | Every TV and radio nearby turns on loudly. | ✓ | test world |
| **Sea of glass** | 235 Bits | ☠ chaos | Up to 12 tiles around you are covered in broken glass (mercy rule). Wearing shoes? | ✓ | test world |
| **Lights out** | 290 Bits | ☠ chaos | Lights nearby go out. | ✓ | test world |
| **Rewind** | 340 Bits | ☠ chaos | Remembers your spot. In 30 seconds you get pulled back there, wherever you are. | ✓ | ✓ |
| **Good morning** | 400 Bits | ♥ help | The clock jumps to 8 am, fatigue drops. | ✓ | ✓ |
| **Doors open** | 425 Bits | ☠ chaos | Doors and windows nearby swing open. | ✓ | test world |
| **Fireworks** | 440 Bits | ♥ help | 6 rockets go off 20 tiles away. The zombies look and walk away from you. | ✓ | ✓ |
| **Shattered** | 475 Bits | ☠ chaos | Windows nearby shatter – loud, and the base is open. | ✓ | test world |
| **Unlocked** | 525 Bits | ♥ help | Doors nearby are unlocked. | ✓ | test world |
| **Teleport mishap** | 575 Bits | ☠ chaos | The character jumps 6–15 tiles to a free spot. Never into a strange house (mercy rule). | ✓ | ✓ |
| **Midnight** | 600 Bits | ☠ chaos | The clock jumps to midnight. | ✓ | ✓ |
| **Time travel** | 610 Bits | ☠ chaos | The clock jumps to 3 am, and in 25 seconds you get pulled back to this spot. | ✓ | ✓ |
| **Magic trick** | 690 Bits | ☠ chaos | Ta-da! The character vanishes and reappears elsewhere, and the zombies around are suddenly skeletons. | ✓ | test world |
| **Fair weather** | 750 Bits | ♥ help | Storm, rain and fog end. | ✓ | ✓ |
| **Thick fog** | 750 Bits | ☠ chaos | Thick fog for 5 minutes. | ✓ | ✓ |
| **Fake exit** | 820 Bits | ☠ chaos | Teleport to a free spot – and 4 zombies are already waiting (mercy rule). | ✓ | ✓ |
| **Burglar alarm** | 825 Bits | ☠ chaos | The nearest house alarm goes off. | ✓ | test world |
| **Night blackout** | 850 Bits | ☠ chaos | It turns 10 pm, then the lights nearby go out. | ✓ | test world |
| **Bouncy ball** | 875 Bits | ☠ chaos | Three teleport jumps in a row, every 4 seconds. | ✓ | ✓ |
| **Emergency exit** | 975 Bits | ♥ help | The character jumps 12–25 tiles to a spot without zombies. Works even when things are tight. | ✓ | ✓ |
| **Daylight** | 1,000 Bits | ♥ help | The clock jumps to 8 in the morning. | ✓ | ✓ |
| **Thunderstorm** | 1,000 Bits | ☠ chaos | A thunderstorm with rain. | ✓ | ✓ |
| **Night hunt** | 1,000 Bits | ☠ chaos | It turns 11 pm, then three zombies come looking for you (mercy rule). | ✓ | ✓ |
| **Zombie disco** | 1,020 Bits | ☠ chaos | Lights out, TVs and radios on, and the zombies around wear clown outfits. | ✓ | test world |
| **Insanity** | 1,100 Bits | ☠ chaos | Thick fog, then zombies come looking for you (mercy rule). | ✓ | ✓ |
| **Heat wave** | 1,300 Bits | ☠ chaos | 40 °C for 10 minutes – thirst and sweat. | ✓ | ✓ |
| **Lightning strike** | 1,400 Bits | ☠ chaos | Lightning strikes nearby. | ✓ | ✓ |
| **Fire!** | 1,750 Bits | ☠ chaos | Fire 10–15 tiles away, never on you or in a building. | ✓ | ✓ |
| **Blizzard** | 2,250 Bits | ☠ chaos | A snowstorm, temperature drops. | ✓ | ✓ |
| **Doomsday** | 3,900 Bits | ☠ chaos | Midnight, a thunderstorm, and then 6 zombies show up around you one by one (mercy rule). | ✓ | ✓ |

#### Show (2)

| Effect | Price | Type | What happens | On | Stream check |
| --- | --- | --- | --- | --- | --- |
| **Morning workout** | 600 Bits | ♥ help | The character gets fitness experience. | ✓ | test world |
| **Lesson** | 900 Bits | ♥ help | Experience in a skill (default: carpentry). | ✓ | test world |

[↑ Contents](#contents)

### Project Zomboid Hardcore (opt-in, Bits only)

Off until you turn Hardcore on. Bits only, minimum price 5,000 Bits by default, with a countdown in the overlay and a cancel button for you.

| Effect | Price | Type | What happens |
| --- | --- | --- | --- |
| **Real bite** | 10,000 Bits | ☠ chaos | A real, infected bite. The character has days left. |
| **Death sentence** | 25,000 Bits | ☠ chaos | The character dies instantly. The save stays, a new character starts. |

[↑ Contents](#contents)

## Counter-Strike 2

Sent into the focused CS2 window as simulated input through AutoHotkey. Effects marked "live" wait for a live round.

### Counter-Strike 2 Channel points

24 effects, 21 on by default

| Effect | Price | Strength | What happens | On |
| --- | --- | --- | --- | --- |
| **ChaosCore is watching** | 50 pts | small | The streamer automatically glances up for a moment. (live) | ✓ |
| **Walk Police** | 100 pts | small | Walk only for 5 seconds. (live) | ✓ |
| **Random Crosshair Color** | 100 pts | small | The crosshair changes color for 15 seconds. (live) | – |
| **Drop Weapon** | 100 pts | small | Drop the current weapon. (live) | – |
| **Ceasefire** | 150 pts | small | No shooting for 3 seconds (left mouse button locked). (live) | ✓ |
| **Own Flashbang** | 150 pts | small | The flashbang is thrown automatically (if available). (live) | ✓ |
| **Inspect Weapon** | 150 pts | small | The weapon is inspected. (live) | – |
| **Jump Spam** | 150 pts | small | About 3 seconds of jump spam. (live) | ✓ |
| **Crouch Spam** | 200 pts | small | About 3 seconds of crouch spam. (live) | ✓ |
| **Scoreboard View** | 200 pts | small | Scoreboard shown for 4 seconds (covers part of the view). (live) | ✓ |
| **Clip that!** | 2,000 pts | small | Saves the last seconds as a clip and highlight. No clip possible? You get your points back. | ✓ |
| **Knife Time** | 200 pts | medium | 5 seconds of mandatory knife only. (live) | ✓ |
| **No Zoom** | 250 pts | medium | No zooming for 15 seconds (right click locked). (live) | ✓ |
| **Huge Crosshair** | 250 pts | medium | A huge crosshair for 15 seconds. (live) | ✓ |
| **Utility Tax** | 300 pts | medium | The next grenade in the inventory is thrown automatically. (live) | ✓ |
| **Hidden Crosshair** | 300 pts | medium | 20 seconds without a crosshair. (live) | ✓ |
| **Route Change** | 350 pts | medium | The streamer changes their route (if the situation allows it). (live) | ✓ |
| **Movement Lock** | 350 pts | medium | No movement for 5 seconds (WASD locked). (live) | ✓ |
| **WASD Inverted** | 400 pts | medium | 20 seconds of inverted controls. (live) | ✓ |
| **Buy Lock** | 400 pts | strong | Buy menu locked for about 25 seconds (usually covers the next buy phase, but not exact round timing). | ✓ |
| **Weapon Tax** | 450 pts | strong | Drop your primary weapon and don't pick it up until the round ends. (live) | ✓ |
| **Inverted Mouse** | 450 pts | strong | 10 seconds of inverted mouse (up/down swapped). (live) | ✓ |
| **Pistol Only** | 500 pts | strong | Pistol only until the round ends. (live) | ✓ |
| **ChaosCore's Curse** | 600 pts | strong | The wheel of fate picks a random challenge. (live) | ✓ |

[↑ Contents](#contents)

### Counter-Strike 2 Bits moments

10 effects, 6 on by default

| Moment | Bits | What happens | On |
| --- | --- | --- | --- |
| **Golden Kill** | 100 | The streamer's next kill is dedicated to you - golden on the overlay and in chat. | ✓ |
| **Bits Jump Spam** | 100 | About 3 seconds of jump spam (triggered by bits). | – |
| **Round Naming** | 150 | The next round carries your name - big on the overlay. | ✓ |
| **Golden Frame** | 200 | A golden frame around the stream for one minute, with your name. | ✓ |
| **Round Curse: Pistol Only** | 300 | Pistol only until the round ends - exactly this curse, no randomness. | ✓ |
| **Bits Ceasefire** | 300 | No shooting for 3 seconds (triggered by bits). | – |
| **Boss Round** | 500 | Premium: huge crosshair and no scope until the round ends - your name in gold. | ✓ |
| **Bits Huge Crosshair** | 500 | A huge crosshair for 15 seconds (triggered by bits). | – |
| **Chaos Parliament** | 800 | Premium: chat votes on three effects for 30 seconds, the winner runs. | ✓ |
| **Bits Curse** | 1,000 | Old (before 2.0): starts the first matching challenge from the curse pool. | – |

[↑ Contents](#contents)

---

Back to the [README](../README.md).
