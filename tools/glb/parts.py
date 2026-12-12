"""Part names the game's pose code moves by name, per cast kind.

Taken from the node names of the original models (tools/asset-manifest.txt), since posing in
src/game/topdown.ts, pose_extra.ts and pose_more.ts looks bones up by these names.
The hero (was "rin") adds the squid hat: `hat` plus six tentacles `hat_t0..hat_t5` that sway in code.
"""

PARTS: dict[str, list[str]] = {
    'auger': ['claw_L', 'claw_R', 'drill', 'tail', 'body'],
    'brood': ['door_L', 'door_R', 'head', 'track_L', 'track_R', 'hull'],
    'bulwark': ['foot_L', 'shin_L', 'thigh_L', 'foot_R', 'shin_R', 'thigh_R', 'head', 'hand_L', 'shield', 'forearm_L', 'upperarm_L', 'gun', 'hand_R', 'forearm_R', 'upperarm_R', 'torso', 'pelvis'],
    'doll': ['hair', 'head', 'hand_L', 'forearm_L', 'upperarm_L', 'hand_R', 'forearm_R', 'upperarm_R', 'chest', 'skirt_B', 'skirt_BL', 'skirt_BR', 'skirt_F', 'skirt_FL', 'skirt_FR', 'foot_L', 'shin_L', 'thigh_L', 'foot_R', 'shin_R', 'thigh_R', 'hips'],
    'gnat': ['wing_L', 'wing_R', 'body'],
    'kite': ['gun', 'rotor_L', 'rotor_R', 'body'],
    'lancer': ['foot_L', 'shin_L', 'thigh_L', 'foot_R', 'shin_R', 'thigh_R', 'head', 'hand_L', 'forearm_L', 'upperarm_L', 'rifle', 'hand_R', 'forearm_R', 'upperarm_R', 'torso', 'pelvis'],
    'matriarch': ['tail_0', 'cable_0', 'tail_1', 'cable_1', 'tail_2', 'cable_2', 'tail_3', 'cable_3', 'tail_4', 'cable_4', 'tail_5', 'cable_5', 'tail_6', 'cable_6', 'tail_7', 'cable_7', 'cables', 'pod1_L', 'fore1_L', 'arm1_L', 'pod1_R', 'fore1_R', 'arm1_R', 'pod2_L', 'fore2_L', 'arm2_L', 'pod2_R', 'fore2_R', 'arm2_R', 'pod3_L', 'fore3_L', 'arm3_L', 'pod3_R', 'fore3_R', 'arm3_R', 'hair', 'head', 'hand_L', 'forearm_L', 'upperarm_L', 'hand_R', 'forearm_R', 'upperarm_R', 'chest', 'waist'],
    'mortar': ['foot_BL', 'shin_BL', 'leg_BL', 'foot_BR', 'shin_BR', 'leg_BR', 'foot_FL', 'shin_FL', 'leg_FL', 'foot_FR', 'shin_FR', 'leg_FR', 'sensor', 'barrel', 'tube', 'hull'],
    'ox': ['jaw_I', 'jaw_O', 'hand_L', 'forearm_L', 'upperarm_L', 'cannon', 'forearm_R', 'upperarm_R', 'body', 'foot_L', 'shin_L', 'thigh_L', 'foot_R', 'shin_R', 'thigh_R', 'hips'],
    'pk_ammoBullets': ['body'],
    'pk_ammoCells': ['body'],
    'pk_ammoShells': ['body'],
    'pk_armor': ['body'],
    'pk_armorBig': ['body'],
    'pk_health': ['body'],
    'pk_healthBig': ['body'],
    'pk_wBreaker': ['body'],
    'pk_wKestrel': ['body'],
    'pk_wLance': ['body'],
    'ram': ['body', 'wheel', 'frame'],
    'rin': ['head', 'hand_L', 'forearm_L', 'upperarm_L', 'breaker', 'hornet', 'kestrel', 'lance', 'hand_R', 'forearm_R', 'upperarm_R', 'chest', 'foot_L', 'shin_L', 'thigh_L', 'foot_R', 'shin_R', 'thigh_R', 'hips'],
    'sentry': ['barrel_L', 'barrel_R', 'eye', 'head', 'base'],
    'skitter': ['saw', 'head', 'shin_BL', 'leg_BL', 'shin_BR', 'leg_BR', 'shin_FL', 'leg_FL', 'shin_FR', 'leg_FR', 'tail', 'body'],
    'spindle': ['claw_0', 'claw_1', 'claw_2', 'arm_0', 'arm_1', 'arm_2', 'collar', 'body'],
    'tick': ['head', 'lamp', 'leg_BL', 'leg_BR', 'leg_FL', 'leg_FR', 'leg_ML', 'leg_MR', 'body'],
    'kani': ['body', 'eye_L', 'eye_R', 'arm_L', 'claw_L', 'pincer_L', 'arm_R', 'claw_R', 'pincer_R',
             'leg_FL', 'leg_ML', 'leg_BL', 'leg_FR', 'leg_MR', 'leg_BR'],
    'mimic': ['body', 'lid', 'leg_FL', 'leg_FR', 'leg_BL', 'leg_BR'],
    'moray': ['seg_0', 'jaw', 'seg_1', 'seg_2', 'seg_3', 'seg_4', 'seg_5', 'fin'],
    'tako': ['mantle', 'eye_L', 'eye_R'] + [f'arm_{i}' for i in range(8)] + [f'tip_{i}' for i in range(8)],
    'siren': ['torso', 'head', 'hair', 'arm_L', 'hand_L', 'arm_R', 'hand_R', 'tail_0', 'tail_1', 'tail_2', 'tail_3', 'fin'],
    'warden': ['head', 'hand_L', 'forearm_L', 'upperarm_L', 'gun', 'hand_R', 'forearm_R', 'upperarm_R', 'chest', 'foot_L', 'shin_L', 'thigh_L', 'foot_R', 'shin_R', 'thigh_R', 'hips'],
}
PARTS["hero"] = PARTS["rin"] + ["hat"] + [f"hat_t{i}" for i in range(6)]
