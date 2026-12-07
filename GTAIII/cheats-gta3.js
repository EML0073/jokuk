/* GTA III cheat rows. Each row names a function already in the re3 debug menu
   (table index), a vehicle the spawn command accepts, or one weapon type
   passed to the game's own give-weapon function. Nothing here is a keyboard code. */
(function () {
  "use strict";

  function row(group, id, en, fr, extra) {
    return Object.assign({ group: group, id: id, en: en, fr: fr || en }, extra || {});
  }

  const items = [
    row("player", "god", "Invincible", "Invincible", { toggle: true, sustain: "god" }),
    row("player", "health", "Full health", "Santé pleine", { fn: 178 }),
    row("player", "armour", "Full armour", "Armure pleine", { fn: 189 }),
    row("player", "money", "$250,000", "$250 000", { fn: 177 }),
    row("player", "money4", "$1,000,000", "1 000 000 $", { fn: 177, times: 4 }),

    row("weapons", "all", "All weapons", "Toutes les armes", { fn: 176 }),
    row("weapons", "w1", "Baseball bat", "Batte", { weapon: 1, ammo: 1 }),
    row("weapons", "w2", "Pistol", "Pistolet", { weapon: 2, ammo: 100 }),
    row("weapons", "w3", "Uzi", "Uzi", { weapon: 3, ammo: 100 }),
    row("weapons", "w4", "Shotgun", "Fusil à pompe", { weapon: 4, ammo: 50 }),
    row("weapons", "w5", "AK-47", "AK-47", { weapon: 5, ammo: 200 }),
    row("weapons", "w6", "M16", "M16", { weapon: 6, ammo: 200 }),
    row("weapons", "w7", "Sniper rifle", "Fusil de précision", { weapon: 7, ammo: 20 }),
    row("weapons", "w8", "Rocket launcher", "Lance-roquettes", { weapon: 8, ammo: 10 }),
    row("weapons", "w9", "Flamethrower", "Lance-flammes", { weapon: 9, ammo: 200 }),
    row("weapons", "w10", "Molotov", "Cocktail Molotov", { weapon: 10, ammo: 10 }),
    row("weapons", "w11", "Grenade", "Grenade", { weapon: 11, ammo: 10 }),
    row("weapons", "w12", "Detonator", "Détonateur", { weapon: 12, ammo: 5 }),

    row("wanted", "up", "Wanted level up", "Recherche +1", { fn: 179 }),
    row("wanted", "down", "Wanted level down", "Recherche −1", { fn: 180 }),
    row("wanted", "clear", "Clear wanted level", "Effacer la recherche", { fn: 180, times: 6 }),
    row("wanted", "six", "Six stars", "Six étoiles", { fn: 179, times: 6 }),

    row("driving", "tank", "Get in a tank", "Monter dans un char", { fn: 181 }),
    row("driving", "wheels", "Only wheels", "Seulement les roues", { toggle: true, fn: 195 }),
    row("driving", "fly", "Flying cars", "Voitures volantes", { toggle: true, fn: 196 }),
    row("driving", "grip", "Perfect grip", "Adhérence parfaite", { toggle: true, fn: 197 }),
    row("driving", "limbs", "Nasty limbs", "Membres qui sautent", { toggle: true, fn: 198 }),

    row("world", "sunny", "Sunny weather", "Temps ensoleillé", { fn: 190 }),
    row("world", "cloudy", "Cloudy weather", "Temps nuageux", { fn: 191 }),
    row("world", "rain", "Rain", "Pluie", { fn: 192 }),
    row("world", "fog", "Fog", "Brouillard", { fn: 193 }),
    row("world", "fastweather", "Fast weather", "Météo rapide", { fn: 194 }),
    row("world", "fasttime", "Fast time", "Temps rapide", { fn: 187 }),
    row("world", "slowtime", "Slow time", "Temps lent", { fn: 188 }),
    row("world", "blow", "Blow up cars", "Faire exploser les voitures", { fn: 182 }),
    row("world", "mayhem", "Mayhem", "Chaos", { toggle: true, fn: 184 }),
    row("world", "armed", "Armed pedestrians", "Passants armés", { toggle: true, fn: 186 }),
  ];

  /* SpawnCar refuses these ids (train, helicopter, airport plane, dead dodo, escape). */
  const skip = { 124: 1, 125: 1, 140: 1, 141: 1, 147: 1 };
  const cars = [
    [90, "Landstalker"], [91, "Idaho"], [92, "Stinger"], [93, "Linerunner"],
    [94, "Perennial"], [95, "Sentinel"], [96, "Patriot"], [97, "Firetruck"],
    [98, "Trashmaster"], [99, "Stretch"], [100, "Manana"], [101, "Infernus"],
    [102, "Blista"], [103, "Pony"], [104, "Mule"], [105, "Cheetah"],
    [106, "Ambulance"], [107, "FBI Washington"], [108, "Moonbeam"], [109, "Esperanto"],
    [110, "Taxi"], [111, "Kuruma"], [112, "Bobcat"], [113, "Mr. Whoopee"],
    [114, "BF Injection"], [115, "Romero"], [116, "Police"], [117, "Enforcer"],
    [118, "Securicar"], [119, "Banshee"], [120, "Predator"], [121, "Bus"],
    [122, "Rhino"], [123, "Barracks OL"], [126, "Dodo"], [127, "Coach"],
    [128, "Cabbie"], [129, "Stallion"], [130, "Rumpo"], [131, "RC Bandit"],
    [132, "Bellyup"], [133, "Mr. Wongs"], [134, "Mafia Sentinel"], [135, "Yardie Lobo"],
    [136, "Yakuza Stinger"], [137, "Diablo Stallion"], [138, "Cartel Cruiser"],
    [139, "Hoods Rumpo"], [142, "Speeder"], [143, "Reefer"], [144, "Panlantic"],
    [145, "Flatbed"], [146, "Yankee"], [148, "Borgnine"], [149, "Toyz"], [150, "Ghost"],
  ];
  for (let i = 0; i < cars.length; i++) {
    const id = cars[i][0];
    if (skip[id]) continue;
    items.push(row("vehicles", "car" + id, cars[i][1], cars[i][1], { model: id }));
  }

  window.PIXR_CHEATS_GTA3 = items;
})();
