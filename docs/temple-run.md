# HYŌKAI · A dive through the temples

These screenshots come from the local production build in Chrome. They use seed 71223. The game’s debug controls staged encounters for the camera.

## The submerged courts

Press **Tab**, tap the radar or press **D-pad up** to change your destination. One more press after Storm returns you to the main objective. Follow the gold chevrons. The map stays north-up while you aim.

![A gold route to the Champion room, with both trial prizes displayed below the map](screens/temple-routes.jpg)

Check the label above a trial gate before crossing. The first trial you clear on this floor awards its prize to every diver. You can skip both rooms.

![The Storm gate offers 15 maximum health](screens/temple-gate.jpg)

## The Frozen Archive and Temple of Tides

B2 always takes you to the ice. A hold objective charges while a living player stays in the circle. The first relic choice on B2 completes the pair you started on B1.

![A manta crossing the hold ring on cracked ice](screens/temple-ice.jpg)

Poseidon guards B3. When he lifts his trident, leave the three marks on the ground. Look for the gap as his wall of projectiles approaches.

![Poseidon in the center of the trident mosaic](screens/temple-poseidon.jpg)

## The forge

Cross the bridges above the molten rock of B4 and B5 to reach Talos.

![Fire bowls and basalt along the Cinder Quay](screens/temple-fire.jpg)

When Talos lowers his horns, roll sideways. The grate on his chest opens before he releases a fan of fire.

![Talos guarding the bronze sun on B6](screens/temple-talos.jpg)

## The moonlit gardens

The Moonlit Grove on B7 leads into the Orchard of Woe on B8.

![Flowers and a crescent gate in the Moonlit Grove](screens/temple-grove.jpg)

The Kraken Queen is the final guardian. Defeat her in the Trench Heart to finish the dive.

![The Kraken Queen surrounded by rings of projectiles on B9](screens/temple-queen.jpg)

## Diving together

The lift waits for every living crew member to step onto the lit platform. The name above the lift tells you where it leads.

![A three-player session waiting for its third diver at the lift](screens/temple-crew.png)

### What was checked

- A scripted solo player followed the sonar, fought through B1 and B2, collected the keycard and reached B3 without teleporting or using invulnerability. Separate staged fights used invulnerability to verify boss phases and lift activation.
- A generation check covered 30 seeds across all nine floors. It checked starting positions, route availability for objectives and exits, and both trial entrances on non-guardian floors.
- Three isolated Chrome pages played together over WebRTC and in separate LAN tests. [Co-op test details](coop-verification.md) describe the setup. Physical devices on different networks still need a field test.
