// MovePy · catálogo de vehículos para los formularios (marcas y modelos comunes en Paraguay).
// Si la marca o el modelo no está en la lista, los formularios ofrecen "Otra marca" / "Otro modelo" para escribirlo.
// El año se limita a MIN_YEAR … año actual + 1 (el servidor aplica la misma regla).

export const MIN_YEAR = 1998;
export const yearOptions = () => {
  const max = new Date().getFullYear() + 1;
  return Array.from({ length: max - MIN_YEAR + 1 }, (_, i) => max - i);
};

export const COLORS = [
  'Blanco', 'Negro', 'Gris', 'Plata', 'Rojo', 'Bordó', 'Azul', 'Celeste', 'Verde', 'Amarillo', 'Naranja',
  'Marrón', 'Beige', 'Dorado', 'Violeta', 'Rosado',
];

/** Autos y camionetas: marca → modelos. */
export const AUTO = {
  Toyota: ['Corolla', 'Corolla Cross', 'Yaris', 'Vitz', 'Etios', 'Agya', 'Raize', 'Rush', 'RAV4', 'Hilux', 'SW4', 'Fortuner', 'Land Cruiser', 'Land Cruiser Prado', 'Avanza', 'Allion', 'Premio', 'Probox', 'Succeed', 'Belta', 'Platz', 'Passo', 'Camry', 'Prius', 'C-HR', 'Hiace'],
  Nissan: ['March', 'Versa', 'Sentra', 'Tiida', 'Note', 'Kicks', 'X-Trail', 'Qashqai', 'Frontier', 'Navara', 'AD Van', 'Sunny', 'Wingroad', 'Pathfinder'],
  Hyundai: ['HB20', 'Grand i10', 'i10', 'i20', 'Accent', 'Elantra', 'Creta', 'Venue', 'Tucson', 'Santa Fe', 'H-1', 'Atos'],
  Kia: ['Picanto', 'Rio', 'Soluto', 'Cerato', 'K3', 'Sonet', 'Seltos', 'Sportage', 'Sorento', 'Carnival', 'Soul'],
  Chevrolet: ['Onix', 'Prisma', 'Joy', 'Spin', 'Cruze', 'Tracker', 'Captiva', 'Equinox', 'S10', 'Montana', 'Aveo', 'Sail', 'Spark', 'Classic', 'Corsa', 'Celta', 'Cobalt'],
  Volkswagen: ['Gol', 'Voyage', 'Fox', 'Polo', 'Virtus', 'Vento', 'Golf', 'Nivus', 'T-Cross', 'Taos', 'Tiguan', 'Amarok', 'Saveiro', 'Up!', 'Suran'],
  Ford: ['Ka', 'Fiesta', 'Focus', 'EcoSport', 'Territory', 'Kuga', 'Escape', 'Ranger', 'Everest', 'F-150'],
  Suzuki: ['Alto', 'Celerio', 'Swift', 'Dzire', 'Baleno', 'Ignis', 'S-Presso', 'Ertiga', 'Vitara', 'Grand Vitara', 'Jimny', 'SX4', 'Every'],
  Mitsubishi: ['Mirage', 'Lancer', 'ASX', 'Outlander', 'Eclipse Cross', 'L200', 'Montero', 'Montero Sport', 'Pajero'],
  Honda: ['Fit', 'City', 'Civic', 'HR-V', 'WR-V', 'CR-V', 'Accord', 'Freed'],
  Renault: ['Kwid', 'Sandero', 'Logan', 'Stepway', 'Clio', 'Duster', 'Oroch', 'Captur', 'Koleos', 'Kangoo', 'Fluence', 'Megane'],
  Fiat: ['Mobi', 'Uno', 'Palio', 'Siena', 'Argo', 'Cronos', 'Strada', 'Toro', 'Fiorino', 'Pulse', 'Fastback', 'Punto'],
  Peugeot: ['208', '2008', '301', '308', '3008', '5008', 'Partner', 'Expert'],
  Citroën: ['C3', 'C3 Aircross', 'C4', 'C4 Cactus', 'C-Elysée', 'Berlingo'],
  Chery: ['QQ', 'Tiggo 2', 'Tiggo 3', 'Tiggo 4', 'Tiggo 7', 'Tiggo 8', 'Arrizo 5', 'Fulwin'],
  JAC: ['J2', 'J3', 'S2', 'S3', 'JS2', 'JS3', 'JS4', 'T6', 'T8'],
  BYD: ['Dolphin', 'Dolphin Mini', 'Seal', 'Yuan Plus', 'Song Plus', 'Tang', 'F0', 'F3'],
  Geely: ['Coolray', 'Emgrand', 'Azkarra', 'GX3'],
  'Great Wall': ['Wingle', 'Poer'],
  Haval: ['H2', 'H6', 'Jolion', 'Dargo'],
  Changan: ['Alsvin', 'CS15', 'CS35', 'CS55', 'Hunter'],
  DFSK: ['Glory 500', 'Glory 580', 'C31', 'K01'],
  Mazda: ['Mazda2', 'Mazda3', 'CX-3', 'CX-30', 'CX-5', 'BT-50', 'Demio'],
  Subaru: ['Impreza', 'XV', 'Forester', 'Outback', 'Legacy'],
  Isuzu: ['D-Max', 'MU-X'],
  Jeep: ['Renegade', 'Compass', 'Wrangler', 'Grand Cherokee'],
  'Mercedes-Benz': ['Clase A', 'Clase C', 'Clase E', 'GLA', 'GLC', 'Sprinter'],
  BMW: ['Serie 1', 'Serie 3', 'Serie 5', 'X1', 'X3', 'X5'],
  Audi: ['A1', 'A3', 'A4', 'Q2', 'Q3', 'Q5'],
  RAM: ['700', '1000', '1500'],
};

/** Motos: marca → modelos. */
export const MOTO = {
  Honda: ['CG 150 Titan', 'CG 160', 'CG 125', 'Wave 110', 'Biz 125', 'XR 150L', 'XR 190L', 'XRE 300', 'CB 190R', 'CB 250 Twister', 'NXR 160 Bros', 'Pop 110', 'Elite 125', 'PCX 160', 'Navi'],
  Yamaha: ['YBR 125', 'YB 125', 'FZ 150', 'FZ 25', 'XTZ 125', 'XTZ 150', 'XTZ 250', 'Crypton 110', 'Fazer 150', 'Factor 150', 'MT-03', 'NMAX 155', 'Ray ZR', 'Crux'],
  Kenton: ['GL 150', 'GL 125', 'Super Max 125', 'Pegasus 150', 'Bravo 150', 'Monster 200', 'Cross 200', 'Hunter 200', 'Jet 110', 'Spirit 125'],
  Leopard: ['Max 125', 'Max 150', 'Ninja 150', 'Fire 200', 'Rider 150', 'Space 110', 'Space 125'],
  Star: ['Turbo 125', 'Turbo 150', 'Max 150', 'Cross 200', 'Fly 110'],
  Taiga: ['TG 150', 'Rocket 125', 'Cross 200', 'Max 110'],
  Suzuki: ['EN 125', 'GN 125', 'GSX 125', 'DR 150', 'Gixxer 150', 'AX 100', 'Burgman 125'],
  Bajaj: ['Boxer 150', 'Platina 125', 'Pulsar NS 125', 'Pulsar NS 160', 'Pulsar NS 200', 'Discover 125', 'Dominar 250', 'Dominar 400'],
  TVS: ['Apache RTR 160', 'Apache RTR 200', 'Raider 125', 'HLX 125', 'Ntorq 125'],
  Hero: ['Hunk 160R', 'Ignitor 125', 'Eco Deluxe 100', 'Xpulse 200'],
  Kawasaki: ['Ninja 300', 'Ninja 400', 'Z400', 'KLX 150', 'KLX 300', 'Versys-X 300'],
  Motomel: ['CG 150', 'Skua 150', 'Blitz 110', 'Sirius 150'],
  Zanella: ['ZB 110', 'RX 150', 'ZR 150'],
  Keeway: ['RKS 150', 'Superlight 200', 'K-Light 202'],
  Haojue: ['DK 150', 'NK 150', 'KA 135'],
  Mondial: ['LD 110', 'MD 150', 'HD 254'],
};

/** Camionetas comparten el catálogo de autos (pick-ups y SUV). */
export const brandsFor = (category) => Object.keys(category === 'moto' ? MOTO : AUTO).sort((a, b) => a.localeCompare(b, 'es'));
export const modelsFor = (category, brand) => ((category === 'moto' ? MOTO : AUTO)[brand] || []).slice().sort((a, b) => a.localeCompare(b, 'es', { numeric: true }));
