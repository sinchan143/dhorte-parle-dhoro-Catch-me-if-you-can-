import * as THREE from 'three';
import { TextureLibrary } from '../textures';
import { FoodId, PowerUpId } from '../types';

const sharedFoodMatCache = new Map<string, THREE.MeshStandardMaterial>();
const foodProtoCache = new Map<string, THREE.Group>();
let coinProtoCache: THREE.Group | null = null;
const powerUpProtoCache = new Map<PowerUpId, THREE.Group>();

function stdMat(
  color: string | number,
  roughness = 0.55,
  metalness = 0.05,
  envMapIntensity = 0.65,
): THREE.MeshStandardMaterial {
  const cHex = typeof color === 'number' ? color.toString(16) : color.toLowerCase();
  const key = `${cHex}|${roughness.toFixed(2)}|${metalness.toFixed(2)}|${envMapIntensity.toFixed(2)}`;
  let mat = sharedFoodMatCache.get(key);
  if (!mat) {
    mat = new THREE.MeshStandardMaterial({ color, roughness, metalness, envMapIntensity });
    mat.userData.shared = true;
    sharedFoodMatCache.set(key, mat);
  }
  return mat;
}

function markSharedSubtree(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const m = obj as THREE.Mesh;
    if (m.isMesh) {
      if (m.geometry) m.geometry.userData.shared = true;
      if (Array.isArray(m.material)) {
        m.material.forEach((mat) => {
          if (mat) mat.userData.shared = true;
        });
      } else if (m.material) {
        m.material.userData.shared = true;
      }
    }
  });
}

function createLeafPlate(): THREE.Group {
  const leaf = new THREE.Group();
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(0.37, 0.29, 0.032, 20),
    stdMat('#397A31', 0.58, 0.03),
  );
  base.position.y = 0.018;
  leaf.add(base);

  // Subtle raised banana-leaf rim & midrib vein
  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(0.365, 0.014, 6, 24),
    stdMat('#2C6225', 0.64, 0.02),
  );
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.034;
  leaf.add(rim);

  const midrib = new THREE.Mesh(
    new THREE.BoxGeometry(0.016, 0.01, 0.68),
    stdMat('#67A84A', 0.5, 0.02),
  );
  midrib.position.y = 0.035;
  leaf.add(midrib);

  return leaf;
}

function createBrassPlate(): THREE.Group {
  const plate = new THREE.Group();
  const pts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.28, 0.0),
    new THREE.Vector2(0.35, 0.028),
    new THREE.Vector2(0.39, 0.068),
    new THREE.Vector2(0.372, 0.074),
    new THREE.Vector2(0.32, 0.036),
    new THREE.Vector2(0.0, 0.032),
  ];
  const mesh = new THREE.Mesh(
    new THREE.LatheGeometry(pts, 24),
    stdMat('#E6B438', 0.2, 0.9),
  );
  plate.add(mesh);
  return plate;
}

function createTurnedBowl(
  topR: number,
  botR: number,
  height: number,
  mat: THREE.Material,
): THREE.Mesh {
  const pts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(botR, 0.0),
    new THREE.Vector2(botR * 1.15, height * 0.25),
    new THREE.Vector2(topR * 0.96, height * 0.78),
    new THREE.Vector2(topR * 1.05, height),
    new THREE.Vector2(topR * 0.92, height),
    new THREE.Vector2(topR * 0.85, height * 0.72),
    new THREE.Vector2(botR * 0.8, 0.03),
    new THREE.Vector2(0.0, 0.03),
  ];
  return new THREE.Mesh(new THREE.LatheGeometry(pts, 24), mat);
}

function createLemonWedge(pos: THREE.Vector3, rotY = 0): THREE.Group {
  const g = new THREE.Group();
  g.position.copy(pos);
  g.rotation.y = rotY;
  const rind = new THREE.Mesh(
    new THREE.CylinderGeometry(0.075, 0.075, 0.036, 12, 1, false, 0, Math.PI),
    stdMat('#DFCF2E', 0.48, 0.02),
  );
  rind.rotation.z = Math.PI / 2;
  g.add(rind);
  const pulp = new THREE.Mesh(
    new THREE.CircleGeometry(0.068, 12, 0, Math.PI),
    stdMat('#F6F0A8', 0.28, 0.04),
  );
  pulp.rotation.y = Math.PI / 2;
  pulp.position.x = 0.019;
  g.add(pulp);
  return g;
}

function createOnionRing(x: number, y: number, z: number, r = 0.055): THREE.Mesh {
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(r, 0.012, 6, 16),
    stdMat('#EED8EA', 0.42, 0.02),
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.set(x, y, z);
  return ring;
}

function createAuraRing(color: string, radius = 0.44): THREE.Mesh {
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(radius, 0.018, 8, 28),
    new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    }),
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.055;
  return ring;
}

export function createFoodModel(id: FoodId, texLib?: TextureLibrary): THREE.Group {
  const cacheKey = `${id}_${texLib?.newspaperCone?.uuid ?? ''}`;
  let proto = foodProtoCache.get(cacheKey);
  if (proto) {
    return proto.clone(true);
  }
  proto = buildFoodModelProto(id, texLib);
  markSharedSubtree(proto);
  foodProtoCache.set(cacheKey, proto);
  return proto.clone(true);
}

function buildFoodModelProto(id: FoodId, texLib?: TextureLibrary): THREE.Group {
  const g = new THREE.Group();
  g.name = `food_${id}`;

  switch (id) {
    case 'rosogolla': {
      // Turned brass bowl of glossy syrup-soaked rosogollas with saffron strands
      g.add(createAuraRing('#FFF3D1', 0.44));
      g.add(createTurnedBowl(0.34, 0.21, 0.19, stdMat('#E6B438', 0.2, 0.9)));

      const syrup = new THREE.Mesh(
        new THREE.CircleGeometry(0.305, 22),
        stdMat('#FFF1C2', 0.08, 0.14, 0.95),
      );
      syrup.rotation.x = -Math.PI / 2;
      syrup.position.y = 0.165;
      g.add(syrup);

      const ballMat = stdMat('#FFFDF7', 0.16, 0.05, 0.85);
      const saffronMat = stdMat('#D94B1A', 0.5);
      const coords = [
        [0, 0.23, 0],
        [0.145, 0.195, 0.085],
        [-0.145, 0.195, 0.075],
        [0, 0.195, -0.155],
      ];
      coords.forEach(([x, y, z], idx) => {
        const b = new THREE.Mesh(new THREE.SphereGeometry(0.115, 16, 12), ballMat);
        b.scale.set(1.04, 0.94, 1.02);
        b.position.set(x, y, z);
        g.add(b);
        if (idx === 0 || idx === 1) {
          const strand = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.008, 0.009), saffronMat);
          strand.position.set(x, y + 0.106, z);
          strand.rotation.y = idx * 0.9 + 0.3;
          g.add(strand);
        }
      });
      break;
    }

    case 'sandesh': {
      // Fluted moulded milk sweets with crushed pistachio & saffron on veined banana leaf
      g.add(createAuraRing('#F6DF9A', 0.43));
      g.add(createLeafPlate());
      const sweetMat = stdMat('#FBE4A2', 0.5, 0.02);
      const ridgeMat = stdMat('#EBC874', 0.56, 0.02);
      const pistaMat = stdMat('#549B32', 0.62);
      const saffronMat = stdMat('#D64E18', 0.5);
      const positions = [
        [-0.14, 0.095, 0.06],
        [0.14, 0.095, 0.055],
        [0, 0.145, -0.095],
      ];
      positions.forEach(([x, y, z], idx) => {
        const piece = new THREE.Mesh(new THREE.CylinderGeometry(0.108, 0.128, 0.092, 10), sweetMat);
        piece.position.set(x, y, z);
        piece.rotation.y = idx * 0.5;
        g.add(piece);
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.014, 6, 12), ridgeMat);
        rim.rotation.x = Math.PI / 2;
        rim.position.set(x, y + 0.046, z);
        g.add(rim);
        const dot = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 6), pistaMat);
        dot.scale.set(1.2, 0.6, 0.85);
        dot.position.set(x + 0.012, y + 0.052, z);
        g.add(dot);
        const speck = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.008, 0.008), saffronMat);
        speck.position.set(x - 0.02, y + 0.052, z + 0.01);
        speck.rotation.y = idx * 1.1;
        g.add(speck);
      });
      break;
    }

    case 'mishti_doi': {
      // Authentic twine-rimmed terracotta bhaanr with domed caramelized sweet curd & tiny brass spoon
      g.add(createAuraRing('#E89A68', 0.41));
      const potMat = stdMat('#C65A32', 0.84, 0.02);
      const pts = [
        new THREE.Vector2(0.0, 0),
        new THREE.Vector2(0.2, 0),
        new THREE.Vector2(0.295, 0.18),
        new THREE.Vector2(0.245, 0.35),
        new THREE.Vector2(0.285, 0.41),
        new THREE.Vector2(0.24, 0.43),
      ];
      g.add(new THREE.Mesh(new THREE.LatheGeometry(pts, 24), potMat));

      // Woven twine rim band around clay neck
      const twine = new THREE.Mesh(
        new THREE.TorusGeometry(0.252, 0.013, 6, 22),
        stdMat('#D9B982', 0.88, 0.01),
      );
      twine.rotation.x = Math.PI / 2;
      twine.position.y = 0.36;
      g.add(twine);

      // Slightly domed glossy caramelized curd with toasted brown rim
      const curd = new THREE.Mesh(
        new THREE.SphereGeometry(0.236, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.38),
        stdMat('#E8B476', 0.22, 0.06, 0.85),
      );
      curd.scale.set(1, 0.28, 1);
      curd.position.y = 0.395;
      g.add(curd);

      const toastRim = new THREE.Mesh(
        new THREE.TorusGeometry(0.215, 0.018, 6, 20),
        stdMat('#B97842', 0.42),
      );
      toastRim.rotation.x = Math.PI / 2;
      toastRim.position.y = 0.418;
      g.add(toastRim);

      // Tiny brass spoon tucked on rim
      const spoonMat = stdMat('#E4B43C', 0.22, 0.88);
      const spoonHandle = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.22, 0.012), spoonMat);
      spoonHandle.position.set(0.16, 0.49, 0.04);
      spoonHandle.rotation.z = -0.58;
      g.add(spoonHandle);
      break;
    }

    case 'kachuri': {
      // Puffed golden Club Kachuri pair with crisp edge + alur dom cup & coriander garnish
      g.add(createAuraRing('#E3A648', 0.44));
      g.add(createLeafPlate());
      const kachMat = stdMat('#DB8E2A', 0.62, 0.02);
      const puffRimMat = stdMat('#C7791C', 0.68, 0.02);

      const k1 = new THREE.Mesh(new THREE.SphereGeometry(0.18, 16, 12), kachMat);
      k1.scale.set(1.12, 0.56, 1.05);
      k1.position.set(-0.125, 0.125, 0.04);
      g.add(k1);
      const k1Rim = new THREE.Mesh(new THREE.TorusGeometry(0.168, 0.014, 6, 18), puffRimMat);
      k1Rim.rotation.x = Math.PI / 2;
      k1Rim.position.set(-0.125, 0.125, 0.04);
      g.add(k1Rim);

      const k2 = k1.clone();
      k2.position.set(0.135, 0.17, -0.06);
      k2.rotation.z = -0.24;
      g.add(k2);

      const cup = createTurnedBowl(0.115, 0.08, 0.11, stdMat('#A24E28', 0.84));
      cup.position.set(0.11, 0.036, 0.17);
      g.add(cup);
      const curry = new THREE.Mesh(
        new THREE.CircleGeometry(0.098, 16),
        stdMat('#C24E16', 0.24, 0.05, 0.8),
      );
      curry.rotation.x = -Math.PI / 2;
      curry.position.set(0.11, 0.138, 0.17);
      g.add(curry);
      // Fresh coriander leaf speck
      const leaf = new THREE.Mesh(new THREE.CircleGeometry(0.024, 6), stdMat('#2E8B32', 0.5));
      leaf.rotation.x = -Math.PI / 2;
      leaf.position.set(0.095, 0.144, 0.16);
      g.add(leaf);
      break;
    }

    case 'phuchka': {
      // Crisp hollow puris filled with spiced potato/chana masala beside tangy tok-jol terracotta cup
      g.add(createAuraRing('#D9A146', 0.45));
      g.add(createLeafPlate());
      const puriMat = stdMat('#D99234', 0.72, 0.02);
      const fillMat = stdMat('#694322', 0.55);
      const sevMat = stdMat('#F0C848', 0.6);

      const coords = [
        [-0.145, 0.125, 0.065],
        [-0.02, 0.125, -0.155],
        [-0.08, 0.23, -0.02],
      ];
      coords.forEach(([x, y, z], idx) => {
        const puri = new THREE.Mesh(new THREE.SphereGeometry(0.106, 14, 10), puriMat);
        puri.scale.set(1.04, 0.88, 1.04);
        puri.position.set(x, y, z);
        g.add(puri);
        const hole = new THREE.Mesh(new THREE.CircleGeometry(0.048, 10), fillMat);
        hole.rotation.x = -Math.PI / 2;
        hole.position.set(x, y + 0.091, z);
        g.add(hole);
        if (idx === 2) {
          const sev = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.01, 0.014), sevMat);
          sev.position.set(x, y + 0.098, z);
          sev.rotation.y = 0.6;
          g.add(sev);
        }
      });

      // Authentic terracotta cup filled with bright olive-green tok jol (tamarind water)
      const tokCup = createTurnedBowl(0.118, 0.082, 0.145, stdMat('#B85732', 0.84));
      tokCup.position.set(0.165, 0.036, 0.105);
      g.add(tokCup);
      const tokLiquid = new THREE.Mesh(
        new THREE.CircleGeometry(0.104, 16),
        stdMat('#6E8F2E', 0.1, 0.12, 0.9),
      );
      tokLiquid.rotation.x = -Math.PI / 2;
      tokLiquid.position.set(0.165, 0.168, 0.105);
      g.add(tokLiquid);
      break;
    }

    case 'jhalmuri': {
      // Folded vintage Bengali newspaper thonga overflowing with puffed rice, peanuts, onion & green chili
      g.add(createAuraRing('#E8CE82', 0.43));
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(0.245, 0.56, 18, 1, false),
        new THREE.MeshStandardMaterial({
          color: '#FFFFFF',
          map: texLib?.newspaperCone,
          roughness: 0.9,
        }),
      );
      cone.rotation.x = Math.PI;
      cone.position.y = 0.32;
      g.add(cone);
      const band = new THREE.Mesh(
        new THREE.CylinderGeometry(0.165, 0.135, 0.062, 16),
        stdMat('#A82822', 0.84),
      );
      band.position.y = 0.36;
      g.add(band);

      const muriMat = stdMat('#F7E8B6', 0.7);
      const peanutMat = stdMat('#9E5B28', 0.55);
      const onionMat = stdMat('#E8C4DC', 0.48);
      for (let i = 0; i < 10; i++) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(0.072, 8, 8), muriMat);
        const angle = (i / 10) * Math.PI * 2;
        const r = i === 0 ? 0 : 0.12;
        puff.position.set(Math.cos(angle) * r, 0.595 + (i === 0 ? 0.065 : 0), Math.sin(angle) * r);
        g.add(puff);
      }
      // Roasted peanuts & diced red onion garnish
      [
        [0.06, 0.65, -0.05],
        [-0.08, 0.64, 0.04],
      ].forEach(([px, py, pz]) => {
        const nut = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 6), peanutMat);
        nut.scale.set(1.3, 0.78, 0.86);
        nut.position.set(px, py, pz);
        g.add(nut);
      });
      const onion = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.022, 0.036), onionMat);
      onion.position.set(-0.02, 0.665, 0.08);
      g.add(onion);

      const chili = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.155, 8), stdMat('#21852E', 0.36));
      chili.position.set(0.095, 0.66, 0.05);
      chili.rotation.z = -0.62;
      g.add(chili);
      break;
    }

    case 'telebhaja': {
      // Crispy golden beguni + round aloo chop fritters with green chili & puffed-rice bed
      g.add(createAuraRing('#D17B32', 0.43));
      g.add(createLeafPlate());
      const fryMat = stdMat('#C66E24', 0.72);
      const chopMat = stdMat('#B45A1A', 0.78);

      // Puffed rice bed
      const muriMat = stdMat('#F7E8B6', 0.72);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const m = new THREE.Mesh(new THREE.SphereGeometry(0.036, 7, 6), muriMat);
        m.position.set(Math.cos(a) * 0.21, 0.06, Math.sin(a) * 0.21);
        g.add(m);
      }

      // Crisp elongated beguni slices
      for (let i = 0; i < 2; i++) {
        const fritter = new THREE.Mesh(new THREE.CapsuleGeometry(0.078, 0.24, 6, 10), fryMat);
        fritter.rotation.z = Math.PI / 2;
        fritter.rotation.y = i === 0 ? -0.35 : 0.4;
        fritter.scale.set(0.55, 1, 1);
        fritter.position.set(i === 0 ? -0.06 : 0.04, 0.1 + i * 0.055, -0.02);
        g.add(fritter);
      }
      // Classic round aloo chop
      const chop = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 10), chopMat);
      chop.scale.set(1, 0.56, 1);
      chop.position.set(0.08, 0.1, 0.13);
      g.add(chop);

      const chili = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.13, 8), stdMat('#248832', 0.36));
      chili.position.set(-0.17, 0.085, 0.14);
      chili.rotation.x = Math.PI * 0.45;
      chili.rotation.z = 0.5;
      g.add(chili);
      break;
    }

    case 'ghugni': {
      // Sculpted shalpata leaf bowl with spiced yellow peas, onion, red masala drizzle & wooden spoon
      g.add(createAuraRing('#E8BE38', 0.43));
      g.add(createTurnedBowl(0.32, 0.19, 0.185, stdMat('#587534', 0.84)));

      const peas = new THREE.Mesh(
        new THREE.CircleGeometry(0.28, 20),
        stdMat('#DAA626', 0.36, 0.04, 0.75),
      );
      peas.rotation.x = -Math.PI / 2;
      peas.position.y = 0.165;
      g.add(peas);

      const masala = new THREE.Mesh(
        new THREE.TorusGeometry(0.13, 0.015, 6, 16, Math.PI * 1.3),
        stdMat('#AE3416', 0.35),
      );
      masala.rotation.x = Math.PI / 2;
      masala.position.y = 0.172;
      g.add(masala);

      const onionMat = stdMat('#F0D4E2', 0.48);
      for (let i = 0; i < 6; i++) {
        const bit = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.028, 0.048), onionMat);
        bit.position.set(Math.cos(i * 1.1) * 0.14, 0.186, Math.sin(i * 1.1) * 0.14);
        bit.rotation.y = i;
        g.add(bit);
      }

      const spoon = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.24, 0.012), stdMat('#B88952', 0.78));
      spoon.position.set(0.2, 0.23, 0.02);
      spoon.rotation.z = -0.68;
      g.add(spoon);
      break;
    }

    case 'kathi_roll': {
      // Flaky spiral-edged paratha wrapped in diagonal-folded paper collar with kebab & onion peeking out
      g.add(createAuraRing('#E8CA7E', 0.44));
      const roll = new THREE.Group();
      roll.position.y = 0.34;
      roll.rotation.z = 0.46;

      const paratha = new THREE.Mesh(
        new THREE.CylinderGeometry(0.118, 0.114, 0.56, 18),
        stdMat('#DFBC7A', 0.7),
      );
      roll.add(paratha);

      // Golden flaky edge lip
      const lip = new THREE.Mesh(
        new THREE.TorusGeometry(0.114, 0.016, 6, 18),
        stdMat('#C99442', 0.65),
      );
      lip.rotation.x = Math.PI / 2;
      lip.position.y = 0.275;
      roll.add(lip);

      // Tissue wrap sleeve + vintage red stripe collar
      const wrap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.126, 0.122, 0.33, 18),
        stdMat('#F6F2E8', 0.88),
      );
      wrap.position.y = -0.115;
      roll.add(wrap);
      const stripe = new THREE.Mesh(
        new THREE.CylinderGeometry(0.129, 0.128, 0.04, 18),
        stdMat('#B92F26', 0.78),
      );
      stripe.position.y = 0.02;
      roll.add(stripe);

      // Spiced kebab filling + onion ring + cilantro peeking out top
      const filling = new THREE.Mesh(new THREE.SphereGeometry(0.088, 10, 8), stdMat('#8B3E1E', 0.58));
      filling.position.set(0, 0.285, 0);
      roll.add(filling);
      roll.add(createOnionRing(0.02, 0.32, 0.03, 0.042));
      const herb = new THREE.Mesh(new THREE.CircleGeometry(0.03, 6), stdMat('#2F8C34', 0.48));
      herb.rotation.x = -Math.PI / 2;
      herb.position.set(-0.03, 0.328, -0.02);
      roll.add(herb);

      g.add(roll);
      break;
    }

    case 'fish_fry': {
      // Iconic diamond Bhetki Fish Fry on turned brass plate with kasundi, lemon wedge & onion rings
      g.add(createAuraRing('#DE9236', 0.46));
      g.add(createBrassPlate());
      const shape = new THREE.Shape();
      shape.moveTo(0, 0.295);
      shape.lineTo(0.185, 0);
      shape.lineTo(0, -0.295);
      shape.lineTo(-0.185, 0);
      shape.closePath();
      const geo = new THREE.ExtrudeGeometry(shape, {
        depth: 0.078,
        bevelEnabled: true,
        bevelThickness: 0.024,
        bevelSize: 0.024,
        bevelSegments: 2,
      });
      const fillet = new THREE.Mesh(geo, stdMat('#CC7A26', 0.84));
      fillet.rotation.x = -Math.PI / 2;
      fillet.position.y = 0.05;
      g.add(fillet);

      // Bright yellow kasundi mustard dollop
      const kasundi = new THREE.Mesh(
        new THREE.SphereGeometry(0.058, 10, 8),
        stdMat('#D9AD20', 0.26, 0.04, 0.8),
      );
      kasundi.scale.set(1.08, 0.56, 1.0);
      kasundi.position.set(0.205, 0.058, 0.14);
      g.add(kasundi);

      g.add(createLemonWedge(new THREE.Vector3(-0.205, 0.075, 0.12), 0.7));
      g.add(createOnionRing(-0.16, 0.048, -0.15, 0.052));
      g.add(createOnionRing(-0.08, 0.052, -0.18, 0.044));
      break;
    }

    case 'kabiraji_cutlet': {
      // Golden cutlet wrapped in fine lacy fried egg-net filaments + lemon wedge & onion ring
      g.add(createAuraRing('#F0BC42', 0.46));
      g.add(createBrassPlate());
      const base = new THREE.Mesh(new THREE.SphereGeometry(0.215, 16, 12), stdMat('#C47A26', 0.78));
      base.scale.set(1.22, 0.42, 0.9);
      base.position.y = 0.105;
      g.add(base);

      const netMat = stdMat('#F2D272', 0.58);
      for (let i = 0; i < 9; i++) {
        const strand = new THREE.Mesh(new THREE.TorusGeometry(0.215, 0.011, 6, 20), netMat);
        strand.rotation.x = Math.PI / 2;
        strand.rotation.z = (i / 9) * Math.PI;
        strand.scale.set(1.22, 0.68, 1);
        strand.position.y = 0.165 + (i % 3) * 0.016;
        g.add(strand);
      }
      g.add(createLemonWedge(new THREE.Vector3(0.21, 0.075, 0.14), -0.6));
      g.add(createOnionRing(-0.19, 0.05, 0.14, 0.048));
      break;
    }

    case 'sweets_box': {
      // Rare collectible: ornate red-and-gold Kolkata mishtir baksho with brass corners & ribbon bow!
      g.add(createAuraRing('#FFD24C', 0.56));
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(0.56, 0.28, 0.42),
        stdMat('#B8242A', 0.42, 0.12),
      );
      box.position.y = 0.18;
      g.add(box);
      const lid = new THREE.Mesh(
        new THREE.BoxGeometry(0.6, 0.092, 0.46),
        stdMat('#D4A32E', 0.26, 0.82),
      );
      lid.position.y = 0.34;
      g.add(lid);
      const goldMat = stdMat('#F7D25C', 0.24, 0.86);
      const ribbon1 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.38, 0.48), goldMat);
      ribbon1.position.y = 0.21;
      g.add(ribbon1);
      const ribbon2 = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.38, 0.08), goldMat);
      ribbon2.position.y = 0.21;
      g.add(ribbon2);

      // Ornate ribbon bow loops
      [-1, 1].forEach((side) => {
        const loop = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.02, 8, 16), goldMat);
        loop.position.set(side * 0.08, 0.43, 0);
        loop.rotation.y = Math.PI * 0.12 * side;
        loop.rotation.z = side * 0.38;
        g.add(loop);
      });
      const knot = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 8), stdMat('#FFE382', 0.18, 0.92));
      knot.position.y = 0.425;
      g.add(knot);
      break;
    }
  }

  // Uniform arcade visibility scale
  g.scale.setScalar(1.22);
  g.position.y = 0.45;
  return g;
}

export function createCoinModel(): THREE.Group {
  if (coinProtoCache) return coinProtoCache.clone(true);
  const g = new THREE.Group();
  const coin = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.24, 0.055, 18),
    new THREE.MeshStandardMaterial({
      color: '#F2C138',
      roughness: 0.22,
      metalness: 0.88,
      emissive: '#593A00',
      emissiveIntensity: 0.22,
    }),
  );
  coin.rotation.x = Math.PI / 2;
  g.add(coin);

  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(0.19, 0.02, 6, 18),
    stdMat('#FFE282', 0.18, 0.92),
  );
  rim.position.z = 0.026;
  g.add(rim);
  const rim2 = rim.clone();
  rim2.position.z = -0.026;
  g.add(rim2);
  markSharedSubtree(g);
  coinProtoCache = g;
  return g.clone(true);
}

export function createPowerUpModel(id: PowerUpId): THREE.Group {
  const cached = powerUpProtoCache.get(id);
  if (cached) return cached.clone(true);
  const g = new THREE.Group();
  g.name = `powerup_${id}`;

  const glowColor =
    id === 'magnet'
      ? '#F05252'
      : id === 'shield'
      ? '#4DA3F0'
      : id === 'speed'
      ? '#F59E2D'
      : id === 'protect'
      ? '#2FB380'
      : '#FFD43B';
  g.add(createAuraRing(glowColor, 0.52));

  if (id === 'magnet') {
    const redMat = stdMat('#D93838', 0.34, 0.3);
    const tipMat = stdMat('#D8DCE0', 0.22, 0.9);
    const arch = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.085, 10, 18, Math.PI), redMat);
    arch.rotation.z = Math.PI;
    arch.position.y = 0.42;
    g.add(arch);
    const legL = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.22, 10), tipMat);
    legL.position.set(-0.24, 0.52, 0);
    g.add(legL);
    const legR = legL.clone();
    legR.position.x = 0.24;
    g.add(legR);
  } else if (id === 'shield') {
    const crest = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.2, 0.12, 6),
      stdMat('#3B82C4', 0.28, 0.72),
    );
    crest.rotation.x = Math.PI / 2;
    crest.position.y = 0.45;
    g.add(crest);
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 12, 10),
      stdMat('#F2C94C', 0.2, 0.88),
    );
    core.position.set(0, 0.45, 0.05);
    g.add(core);
  } else if (id === 'speed') {
    const body = new THREE.Mesh(
      new THREE.ConeGeometry(0.22, 0.56, 8),
      stdMat('#E07A22', 0.32, 0.45),
    );
    body.position.y = 0.48;
    g.add(body);
    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.14, 0.26, 8),
      new THREE.MeshBasicMaterial({ color: '#FFE066' }),
    );
    flame.rotation.x = Math.PI;
    flame.position.y = 0.18;
    g.add(flame);
  } else if (id === 'protect') {
    const gem = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.26, 0),
      stdMat('#2FB380', 0.18, 0.55),
    );
    gem.position.y = 0.46;
    g.add(gem);
    const orbit = new THREE.Mesh(
      new THREE.TorusGeometry(0.36, 0.032, 8, 22),
      stdMat('#F4C542', 0.22, 0.9),
    );
    orbit.position.y = 0.46;
    orbit.rotation.x = 0.78;
    g.add(orbit);
    const orbit2 = orbit.clone();
    orbit2.rotation.x = -0.78;
    g.add(orbit2);
  } else {
    const medal = new THREE.Mesh(
      new THREE.CylinderGeometry(0.34, 0.34, 0.1, 20),
      stdMat('#F5C52C', 0.2, 0.92),
    );
    medal.rotation.x = Math.PI / 2;
    medal.position.y = 0.45;
    g.add(medal);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.37, 0.045, 8, 20),
      stdMat('#B82E24', 0.4, 0.2),
    );
    ring.position.y = 0.45;
    g.add(ring);
  }

  markSharedSubtree(g);
  powerUpProtoCache.set(id, g);
  return g.clone(true);
}
