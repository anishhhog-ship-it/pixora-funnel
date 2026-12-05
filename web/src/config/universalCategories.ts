/**
 * Universal business types: lets the review page handle any business, not
 * only the built-in categories in businessCategories.ts.
 *
 * Each family is one line: its words, the topic chips customers can tap,
 * what to call the place, and a review style (archetype). Anything that
 * matches no family still works: its style is guessed from the words and the
 * owner's own business type is used in the reviews. No AI, no API cost.
 */

export type Archetype = 'shop' | 'service' | 'food' | 'care' | 'stay' | 'learning';

export interface BusinessFamily {
  id: string;
  label: string;
  archetype: Archetype;
  /** How reviews refer to the place, e.g. "home decor store". */
  noun: string;
  keywords: string[];
  topics: string[];
}

const fam = (id: string, label: string, archetype: Archetype, noun: string, keywords: string[], topics: string[]): BusinessFamily =>
  ({ id, label, archetype, noun, keywords, topics });

export const BUSINESS_FAMILIES: BusinessFamily[] = [
  fam('home-decor', 'Home Decor & Furnishing', 'shop', 'home decor store', ['home decor', 'home decoration', 'decor', 'furnishing', 'furnishings', 'curtain', 'curtains', 'upholstery', 'cushion', 'carpet', 'carpets', 'rug', 'rugs', 'wallpaper', 'handicraft', 'handicrafts', 'artifacts', 'showpiece', 'home accessories'], ['Product Quality', 'Design & Collection', 'Pricing & Value', 'Staff Guidance', 'Delivery & Fitting', 'Overall Experience']),
  fam('furniture', 'Furniture Store', 'shop', 'furniture store', ['furniture', 'sofa', 'sofas', 'mattress', 'mattresses', 'wardrobe', 'office chairs', 'recliner', 'dining table'], ['Build Quality', 'Design & Comfort', 'Pricing & Value', 'Staff Guidance', 'Delivery & Installation', 'Overall Experience']),
  fam('mobile-shop', 'Mobile & Accessories Store', 'shop', 'mobile store', ['mobile shop', 'mobile store', 'mobile accessories', 'smartphone', 'smartphones', 'phone accessories', 'mobile gallery'], ['Genuine Products', 'Pricing & Offers', 'Staff Knowledge', 'Accessories Range', 'After-sales Support', 'Overall Experience']),
  fam('repair', 'Mobile & Computer Repair', 'service', 'repair shop', ['mobile repair', 'phone repair', 'laptop repair', 'computer repair', 'screen replacement', 'service centre', 'service center', 'repairing'], ['Repair Quality', 'Turnaround Time', 'Fair Pricing', 'Honest Diagnosis', 'Staff Behaviour', 'Overall Experience']),
  fam('appliance-repair', 'AC & Appliance Repair', 'service', 'repair service', ['ac repair', 'ac service', 'appliance repair', 'washing machine repair', 'fridge repair', 'refrigerator repair', 'ro service', 'water purifier'], ['Repair Quality', 'Quick Response', 'Fair Pricing', 'Technician Behaviour', 'Honest Diagnosis', 'Overall Experience']),
  fam('optical', 'Optical & Eyewear', 'shop', 'optical store', ['optical', 'opticals', 'optician', 'eyewear', 'spectacles', 'sunglasses', 'contact lens', 'eye test'], ['Frame Collection', 'Eye Test', 'Lens Quality', 'Pricing & Value', 'Staff Guidance', 'Overall Experience']),
  fam('footwear', 'Footwear Store', 'shop', 'footwear store', ['footwear', 'shoe', 'shoes', 'sneakers', 'chappal', 'sandals', 'slippers'], ['Comfort & Fit', 'Collection & Variety', 'Quality', 'Pricing & Value', 'Staff Help', 'Overall Experience']),
  fam('books', 'Books & Stationery', 'shop', 'book and stationery store', ['bookstore', 'book store', 'book shop', 'books', 'stationery', 'stationary', 'school supplies', 'office supplies'], ['Collection & Variety', 'Pricing', 'Staff Help', 'Availability', 'Quick Billing', 'Overall Experience']),
  fam('toys-gifts', 'Toys & Gifts', 'shop', 'gift shop', ['toy', 'toys', 'gift shop', 'gift store', 'gifts', 'gift gallery', 'novelty'], ['Unique Collection', 'Quality', 'Gift Wrapping', 'Pricing & Value', 'Staff Help', 'Overall Experience']),
  fam('florist', 'Florist', 'shop', 'flower shop', ['florist', 'flower shop', 'flowers', 'bouquet', 'bouquets'], ['Fresh Flowers', 'Bouquet Design', 'On-time Delivery', 'Pricing', 'Staff Help', 'Overall Experience']),
  fam('textiles', 'Sarees & Textiles', 'shop', 'textile store', ['saree', 'sarees', 'textile', 'textiles', 'fabric', 'fabrics', 'cloth store', 'suiting', 'lehenga', 'ethnic wear', 'dupatta', 'handloom'], ['Fabric Quality', 'Collection & Variety', 'Pricing & Value', 'Staff Patience', 'Latest Designs', 'Overall Experience']),
  fam('tailor', 'Tailoring & Boutique', 'service', 'tailoring shop', ['tailor', 'tailors', 'tailoring', 'stitching', 'alteration', 'alterations', 'boutique'], ['Stitching Quality', 'Perfect Fitting', 'On-time Delivery', 'Design Ideas', 'Pricing', 'Overall Experience']),
  fam('watches', 'Watches & Accessories', 'shop', 'watch store', ['watch', 'watches', 'watch store', 'clocks'], ['Genuine Brands', 'Collection', 'Pricing', 'Staff Knowledge', 'Service Support', 'Overall Experience']),
  fam('cosmetics', 'Cosmetics Store', 'shop', 'cosmetics store', ['cosmetics', 'makeup store', 'beauty products', 'skincare store', 'beauty store'], ['Genuine Products', 'Brand Range', 'Pricing & Offers', 'Staff Advice', 'Quick Billing', 'Overall Experience']),
  fam('auto-parts', 'Auto Parts & Accessories', 'shop', 'auto parts store', ['auto parts', 'spare parts', 'car accessories', 'bike accessories', 'tyre', 'tyres', 'tire', 'tires', 'battery shop', 'batteries'], ['Genuine Parts', 'Availability', 'Pricing', 'Fitting Service', 'Staff Knowledge', 'Overall Experience']),
  fam('showroom', 'Car & Bike Showroom', 'shop', 'showroom', ['car showroom', 'bike showroom', 'two wheeler showroom', 'car dealer', 'dealership', 'used cars', 'pre-owned cars', 'automobiles'], ['Sales Experience', 'Test Drive', 'Transparent Pricing', 'Paperwork & Delivery', 'Staff Behaviour', 'Overall Experience']),
  fam('bike-service', 'Two-wheeler Service', 'service', 'bike service centre', ['bike service', 'bike repair', 'two wheeler', 'two-wheeler', 'scooter service', 'motorcycle service'], ['Service Quality', 'Turnaround Time', 'Fair Pricing', 'Honest Advice', 'Staff Behaviour', 'Overall Experience']),
  fam('car-rental', 'Car Rental & Taxi', 'service', 'cab service', ['car rental', 'taxi', 'cab', 'cabs', 'self drive', 'tour and travels', 'tempo traveller'], ['Clean Vehicles', 'Driver Behaviour', 'Punctuality', 'Fair Pricing', 'Easy Booking', 'Overall Experience']),
  fam('driving-school', 'Driving School', 'learning', 'driving school', ['driving school', 'driving training', 'motor training'], ['Patient Trainers', 'Practical Training', 'Licence Support', 'Flexible Timings', 'Fees', 'Overall Experience']),
  fam('laundry', 'Laundry & Dry Cleaning', 'service', 'laundry service', ['laundry', 'dry clean', 'dry cleaning', 'dry cleaners', 'ironing', 'steam press'], ['Cleaning Quality', 'On-time Delivery', 'Careful Handling', 'Pricing', 'Pickup & Drop', 'Overall Experience']),
  fam('packers', 'Packers & Movers', 'service', 'packers and movers', ['packers', 'movers', 'relocation', 'shifting services'], ['Careful Packing', 'On-time Service', 'Transparent Pricing', 'Staff Behaviour', 'Safe Delivery', 'Overall Experience']),
  fam('pest-control', 'Pest Control', 'service', 'pest control service', ['pest control', 'termite', 'fumigation'], ['Effective Treatment', 'Punctuality', 'Safety', 'Pricing', 'Staff Behaviour', 'Overall Experience']),
  fam('printing', 'Printing & Signage', 'service', 'printing shop', ['printing', 'printers', 'flex printing', 'signage', 'xerox', 'photocopy', 'digital printing', 'offset'], ['Print Quality', 'Quick Turnaround', 'Pricing', 'Design Help', 'Staff Behaviour', 'Overall Experience']),
  fam('courier', 'Courier & Logistics', 'service', 'courier service', ['courier', 'logistics', 'parcel', 'cargo', 'transport company', 'transporters'], ['On-time Delivery', 'Safe Handling', 'Pricing', 'Tracking Updates', 'Staff Behaviour', 'Overall Experience']),
  fam('it-services', 'IT & Digital Services', 'service', 'agency', ['software', 'it company', 'it services', 'web design', 'website development', 'digital marketing', 'app development', 'seo services', 'marketing agency'], ['Work Quality', 'Timely Delivery', 'Communication', 'Technical Expertise', 'Value for Money', 'Overall Experience']),
  fam('interior', 'Interior Design', 'service', 'interior design studio', ['interior designer', 'interior design', 'interiors', 'modular kitchen', 'false ceiling'], ['Design Ideas', 'Work Quality', 'On-time Completion', 'Transparent Pricing', 'Communication', 'Overall Experience']),
  fam('construction', 'Construction & Contractors', 'service', 'contractor', ['contractor', 'contractors', 'construction', 'civil work', 'renovation', 'waterproofing'], ['Work Quality', 'Timely Completion', 'Material Quality', 'Fair Pricing', 'Communication', 'Overall Experience']),
  fam('tiles', 'Tiles & Sanitaryware', 'shop', 'tiles showroom', ['tiles', 'tile', 'sanitaryware', 'sanitary ware', 'marble', 'granite', 'bathroom fittings', 'ceramics'], ['Product Quality', 'Design & Collection', 'Pricing & Value', 'Staff Guidance', 'Delivery', 'Overall Experience']),
  fam('solar', 'Solar & Energy', 'service', 'solar company', ['solar', 'solar panel', 'solar panels', 'rooftop solar'], ['Installation Quality', 'Product Quality', 'Transparent Pricing', 'After-sales Support', 'Expert Advice', 'Overall Experience']),
  fam('finance', 'Finance & Insurance', 'service', 'financial services firm', ['insurance', 'loan', 'loans', 'finance', 'financial services', 'investment', 'mutual fund', 'bank'], ['Clear Guidance', 'Quick Processing', 'Staff Behaviour', 'Transparency', 'Support', 'Overall Experience']),
  fam('fuel', 'Fuel Station', 'service', 'fuel station', ['petrol pump', 'fuel station', 'gas station', 'cng station', 'filling station'], ['Accurate Fuel', 'Quick Service', 'Cleanliness', 'Staff Behaviour', 'Facilities', 'Overall Experience']),
  fam('entertainment', 'Gaming & Entertainment', 'service', 'fun zone', ['gaming zone', 'gaming cafe', 'arcade', 'bowling', 'trampoline', 'escape room', 'cinema', 'theatre', 'amusement park', 'water park', 'play area', 'kids play'], ['Fun Experience', 'Safety', 'Staff Behaviour', 'Cleanliness', 'Value for Money', 'Overall Experience']),
  fam('turf', 'Sports Academy & Turf', 'learning', 'sports academy', ['turf', 'box cricket', 'cricket academy', 'football academy', 'swimming pool', 'swimming classes', 'badminton court', 'sports academy', 'skating'], ['Coaching Quality', 'Facilities', 'Maintenance', 'Booking Ease', 'Pricing', 'Overall Experience']),
  fam('cyber', 'Cyber Cafe & Online Services', 'service', 'cyber cafe', ['cyber cafe', 'internet cafe', 'online form', 'csc centre', 'common service centre'], ['Quick Service', 'Helpful Staff', 'Fair Charges', 'Accuracy', 'Facilities', 'Overall Experience']),
  fam('tattoo', 'Tattoo Studio', 'service', 'tattoo studio', ['tattoo', 'tattoos', 'piercing'], ['Artist Skill', 'Hygiene', 'Design Ideas', 'Pricing', 'Comfort', 'Overall Experience']),
  fam('coworking', 'Co-working Space', 'service', 'co-working space', ['coworking', 'co-working', 'shared office', 'business centre'], ['Workspace Comfort', 'Internet Speed', 'Amenities', 'Community', 'Pricing', 'Overall Experience']),
  fam('agri', 'Seeds & Agri Store', 'shop', 'agri store', ['seeds', 'fertilizer', 'fertilizers', 'pesticide', 'pesticides', 'agri', 'agro', 'plant nursery', 'nursery plants'], ['Product Quality', 'Expert Advice', 'Pricing', 'Availability', 'Staff Help', 'Overall Experience']),
  fam('meat', 'Meat & Fish Shop', 'shop', 'meat shop', ['meat', 'chicken shop', 'chicken centre', 'mutton', 'fish market', 'fish shop', 'seafood shop', 'butcher'], ['Freshness', 'Hygiene', 'Cutting & Cleaning', 'Pricing', 'Quick Service', 'Overall Experience']),
  fam('dairy', 'Dairy & Milk Products', 'shop', 'dairy', ['dairy', 'milk', 'paneer', 'ghee'], ['Freshness', 'Purity', 'Hygiene', 'Pricing', 'Home Delivery', 'Overall Experience']),
  fam('organic', 'Organic & Dry Fruits', 'shop', 'store', ['organic', 'health food', 'dry fruits', 'dry fruit', 'nuts', 'spices', 'masala'], ['Product Quality', 'Freshness', 'Variety', 'Pricing', 'Staff Help', 'Overall Experience']),
  fam('sweets', 'Sweets & Mithai', 'food', 'sweet shop', ['sweet shop', 'sweets', 'mithai', 'halwai', 'namkeen'], ['Taste & Freshness', 'Variety', 'Hygiene', 'Packaging', 'Pricing', 'Overall Experience']),
  fam('desserts', 'Ice Cream & Desserts', 'food', 'dessert place', ['ice cream', 'icecream', 'gelato', 'dessert', 'desserts', 'kulfi', 'waffle', 'waffles'], ['Taste', 'Flavours & Variety', 'Freshness', 'Hygiene', 'Value for Money', 'Overall Experience']),
  fam('juice', 'Juice & Beverages', 'food', 'juice bar', ['juice', 'juices', 'smoothie', 'smoothies', 'beverages', 'shake', 'shakes', 'milkshake', 'lassi'], ['Freshness', 'Taste', 'Hygiene', 'Quick Service', 'Pricing', 'Overall Experience']),
  fam('fast-food', 'Street & Fast Food', 'food', 'food joint', ['fast food', 'street food', 'chaat', 'momos', 'pav bhaji', 'shawarma', 'rolls', 'snacks', 'food truck', 'sandwich', 'sandwiches', 'chinese corner'], ['Taste', 'Hygiene', 'Portion Size', 'Quick Service', 'Value for Money', 'Overall Experience']),
  fam('bar', 'Bar & Lounge', 'food', 'lounge', ['bar', 'pub', 'lounge', 'brewery', 'microbrewery', 'nightclub'], ['Drinks & Cocktails', 'Music & Vibe', 'Food', 'Service', 'Ambience', 'Overall Experience']),
  fam('catering', 'Catering & Tiffin', 'food', 'catering service', ['caterer', 'caterers', 'catering', 'tiffin', 'tiffin service', 'meal service'], ['Food Taste', 'Hygiene', 'On-time Service', 'Menu Variety', 'Pricing', 'Overall Experience']),
  fam('hospital', 'Hospital & Nursing Home', 'care', 'hospital', ['hospital', 'nursing home', 'multispeciality', 'multi speciality', 'super speciality', 'maternity'], ['Doctor Care', 'Nursing Staff', 'Cleanliness', 'Waiting Time', 'Billing Transparency', 'Overall Experience']),
  fam('diagnostics', 'Diagnostic Lab', 'care', 'diagnostic centre', ['diagnostic', 'diagnostics', 'pathology', 'path lab', 'lab test', 'blood test', 'x-ray', 'xray', 'scan centre', 'mri', 'ultrasound', 'imaging'], ['Accurate Reports', 'Quick Results', 'Hygiene', 'Staff Behaviour', 'Home Collection', 'Overall Experience']),
  fam('eye-care', 'Eye Hospital', 'care', 'eye hospital', ['eye hospital', 'eye clinic', 'eye care', 'ophthalmologist', 'lasik'], ['Doctor Expertise', 'Modern Equipment', 'Waiting Time', 'Staff Care', 'Clear Guidance', 'Overall Experience']),
  fam('hostel', 'PG & Hostel', 'stay', 'PG', ['pg', 'paying guest', 'hostel', 'hostels', 'co-living', 'coliving'], ['Room Cleanliness', 'Food Quality', 'Safety', 'Amenities', 'Owner Support', 'Overall Experience']),
  fam('dance-music', 'Dance & Music Classes', 'learning', 'academy', ['dance', 'dance class', 'dance classes', 'music class', 'music classes', 'music school', 'guitar', 'singing', 'kathak', 'bharatanatyam', 'art classes', 'drawing classes'], ['Teaching Quality', 'Friendly Teachers', 'Progress', 'Flexible Timings', 'Fees', 'Overall Experience']),
  fam('preschool', 'Preschool & Daycare', 'learning', 'preschool', ['preschool', 'pre school', 'play school', 'playschool', 'daycare', 'day care', 'kindergarten', 'creche'], ['Caring Teachers', 'Safety', 'Learning Activities', 'Cleanliness', 'Parent Communication', 'Overall Experience']),
  fam('school', 'School', 'learning', 'school', ['school', 'public school', 'convent school', 'senior secondary'], ['Teaching Quality', 'Infrastructure', 'Safety', 'Extracurricular Activities', 'Parent Communication', 'Overall Experience']),
];

const ARCHETYPE_TOPICS: Record<Archetype, string[]> = {
  shop: ['Product Quality', 'Collection & Variety', 'Pricing & Value', 'Staff Help', 'Quick Billing', 'Overall Experience'],
  service: ['Service Quality', 'On-time Service', 'Fair Pricing', 'Staff Behaviour', 'Communication', 'Overall Experience'],
  food: ['Taste & Freshness', 'Hygiene', 'Quick Service', 'Value for Money', 'Ambience', 'Overall Experience'],
  care: ['Expert Care', 'Staff Behaviour', 'Cleanliness', 'Waiting Time', 'Clear Guidance', 'Overall Experience'],
  stay: ['Room Comfort', 'Cleanliness', 'Hospitality', 'Location', 'Value for Money', 'Overall Experience'],
  learning: ['Teaching Quality', 'Friendly Staff', 'Facilities', 'Results & Progress', 'Fees', 'Overall Experience'],
};

const ARCHETYPE_WORDS: Array<[Archetype, RegExp]> = [
  ['care', /\b(clinic|hospital|doctor|dr|health|healthcare|medical|lab|therapy|care centre|nursing)\b/],
  ['learning', /\b(class|classes|academy|school|institute|tuition|tuitions|coaching|training|college|university|learning)\b/],
  ['stay', /\b(hotel|resort|stay|inn|lodge|guest house|guesthouse|homestay|villa|hostel)\b/],
  ['food', /\b(restaurant|food|kitchen|cafe|café|dhaba|eatery|bakery|sweets|juice|bar|bistro|diner|canteen|mess)\b/],
  ['shop', /\b(shop|store|stores|mart|emporium|traders|trading|showroom|wholesale|wholesaler|dealer|dealers|distributor|bazaar|collection|collections|enterprises|depot|outlet|boutique|gallery)\b/],
];

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const KEYWORD_INDEX = BUSINESS_FAMILIES
  .flatMap((family) => family.keywords.map((keyword) => ({ family, keyword, re: new RegExp(`(^|[^a-z])${escapeRe(keyword)}([^a-z]|$)`) })))
  .sort((a, b) => b.keyword.length - a.keyword.length);

const clean = (raw?: string) => (raw || '').toLowerCase().replace(/[^a-z0-9&\-\s]/g, ' ').replace(/\s+/g, ' ').trim();

/** The family a free-text business type belongs to, if any (longest keyword wins). */
export function resolveFamily(raw?: string): BusinessFamily | null {
  const text = clean(raw);
  if (!text) return null;
  for (const entry of KEYWORD_INDEX) if (entry.re.test(text)) return entry.family;
  return null;
}

export function guessArchetype(raw?: string): Archetype {
  const text = clean(raw);
  for (const [archetype, re] of ARCHETYPE_WORDS) if (re.test(text)) return archetype;
  return 'service';
}

const PLACE_WORDS = /\b(store|shop|centre|center|clinic|studio|service|services|academy|institute|school|hotel|restaurant|cafe|agency|salon|hub|point|mart|house|works|showroom|hospital|lab|gallery|boutique|emporium|traders|enterprises)$/;
const SUFFIX: Record<Archetype, string> = { shop: 'store', service: 'service', food: 'place', care: 'centre', stay: 'stay', learning: 'institute' };

/** How reviews should refer to this kind of place. */
export function typeNoun(raw?: string): string {
  const family = resolveFamily(raw);
  if (family) return family.noun;
  const text = clean(raw).replace(/&/g, 'and').slice(0, 40).trim();
  if (!text) return 'place';
  return PLACE_WORDS.test(text) ? text : `${text} ${SUFFIX[guessArchetype(raw)]}`;
}

/** Topic chips for any business type. */
export function universalTopics(raw?: string): string[] {
  const family = resolveFamily(raw);
  return family ? family.topics : ARCHETYPE_TOPICS[guessArchetype(raw)];
}

/** Suggestions for a "type of business" picker: built-in names plus every family. */
export function familyLabels(): string[] {
  return BUSINESS_FAMILIES.map((family) => family.label);
}

type Fragments = { openings: string[]; bodies: string[]; topicBodies: string[]; closings: string[] };

/* {biz} = business name, {type} = what the place is, {topic} = the chip the customer tapped. */
const FRAGMENTS: Record<Archetype, Fragments> = {
  shop: {
    openings: [
      'Really happy with my visit to {biz}.',
      'Had a great shopping experience at {biz}.',
      '{biz} is easily one of the best {type}s around.',
      'Visited {biz} today and I am glad I did.',
      'If you are looking for a good {type}, go to {biz}.',
      'Bought from {biz} recently and it was a smooth experience.',
      'Such a nice {type}. {biz} has really impressed me.',
      'My go-to {type} from now on is {biz}.',
    ],
    bodies: [
      'The range they have is impressive and everything looks well kept.',
      'Prices are fair and they explain everything clearly.',
      'The staff were patient and helped me choose without any pressure.',
      'Billing was quick and the packing was neat.',
      'Good quality products at reasonable prices.',
      'They had exactly what I was looking for, and a few things I did not know I needed.',
      'The owner is very friendly and genuinely helpful.',
      'Everything was clearly displayed and easy to find.',
    ],
    topicBodies: [
      'The {topic} really stood out for me.',
      'I was especially happy with the {topic}.',
      'Special mention for the {topic}, it was better than I expected.',
      'What I liked most was the {topic}.',
    ],
    closings: [
      'Highly recommended!',
      'Will definitely shop here again.',
      'Totally worth a visit.',
      'Keep up the good work!',
      'Recommended to all my friends and family.',
      'Five stars from me.',
    ],
  },
  service: {
    openings: [
      'Very happy with the service from {biz}.',
      'Had a great experience with {biz}.',
      '{biz} did a fantastic job for me.',
      'If you need a reliable {type}, {biz} is the one to call.',
      'Took the service of {biz} recently and I am impressed.',
      'Truly professional {type}. Thank you, {biz}.',
      'Finally found a {type} I can trust: {biz}.',
      'Glad I chose {biz}.',
    ],
    bodies: [
      'The work was done neatly and on time.',
      'They were professional, polite and explained everything clearly.',
      'Pricing was transparent with no hidden charges.',
      'Quick response and very good communication throughout.',
      'The team knows their job well and it shows in the result.',
      'They listened to what I needed and delivered exactly that.',
      'Very reasonable charges for the quality of work.',
      'Everything was handled smoothly from start to finish.',
    ],
    topicBodies: [
      'The {topic} was excellent.',
      'I was really impressed by the {topic}.',
      'Special thanks for the {topic}, it made a big difference.',
      'What I liked most was the {topic}.',
    ],
    closings: [
      'Highly recommended!',
      'Will definitely use their service again.',
      'Recommended to anyone looking for this service.',
      'Keep up the great work!',
      'Five stars from me.',
      'Thank you for the great service.',
    ],
  },
  food: {
    openings: [
      'Loved the food at {biz}!',
      'Had a great time at {biz}.',
      '{biz} is easily one of the best {type}s around.',
      'Visited {biz} today and it did not disappoint.',
      'If you are looking for a good {type}, try {biz}.',
      'Such a tasty experience at {biz}.',
      'My new favourite {type} is {biz}.',
      'Stopped by {biz} and I am so glad I did.',
    ],
    bodies: [
      'Everything was fresh and full of flavour.',
      'The place is clean and the service is quick.',
      'Portions are generous and the prices are reasonable.',
      'The staff were friendly and made us feel welcome.',
      'You can tell they use good quality ingredients.',
      'Great taste, great hygiene and great value.',
      'Every item we tried was delicious.',
      'The order came out hot and quickly.',
    ],
    topicBodies: [
      'The {topic} was the highlight for me.',
      'Really impressed with the {topic}.',
      'Special mention for the {topic}.',
      'What I loved most was the {topic}.',
    ],
    closings: [
      'Highly recommended!',
      'Will definitely come back again.',
      'A must-try!',
      'Totally worth it.',
      'Five stars from me.',
      'Keep it up!',
    ],
  },
  care: {
    openings: [
      'Very good experience at {biz}.',
      'Thankful to the team at {biz}.',
      '{biz} is one of the most trustworthy places for care in the area.',
      'Visited {biz} and felt well looked after.',
      'If you are looking for a good {type}, {biz} is a great choice.',
      'Had a reassuring experience at {biz}.',
      'Glad I chose {biz}.',
      'Really satisfied with my visit to {biz}.',
    ],
    bodies: [
      'The staff were caring and explained everything clearly.',
      'The place is very clean and well organised.',
      'Waiting time was short and the process was smooth.',
      'They were patient, professional and kind.',
      'Everything was handled with great care and attention.',
      'I felt comfortable and confident throughout the visit.',
      'Charges were transparent and fair.',
      'Modern facilities and a very helpful team.',
    ],
    topicBodies: [
      'The {topic} was excellent.',
      'I really appreciated the {topic}.',
      'Special thanks for the {topic}.',
      'What stood out most was the {topic}.',
    ],
    closings: [
      'Highly recommended!',
      'Thank you for the wonderful care.',
      'I would recommend them to my family and friends.',
      'Five stars from me.',
      'Truly grateful.',
      'Keep up the great work!',
    ],
  },
  stay: {
    openings: [
      'Had a lovely stay at {biz}.',
      'Very comfortable stay at {biz}.',
      '{biz} is one of the best places to stay around here.',
      'Stayed at {biz} and enjoyed every bit of it.',
      'If you are looking for a good {type}, choose {biz}.',
      'Really pleasant experience staying at {biz}.',
      'Glad I picked {biz} for my stay.',
      'Felt right at home at {biz}.',
    ],
    bodies: [
      'Rooms were clean, comfortable and well maintained.',
      'The staff were warm, helpful and always available.',
      'Great location with everything nearby.',
      'Good value for money.',
      'Check-in was smooth and quick.',
      'Everything we needed was taken care of.',
      'Peaceful, safe and very well managed.',
      'The hospitality was genuinely warm.',
    ],
    topicBodies: [
      'The {topic} was excellent.',
      'Really impressed with the {topic}.',
      'Special mention for the {topic}.',
      'What I liked most was the {topic}.',
    ],
    closings: [
      'Highly recommended!',
      'Will definitely stay here again.',
      'Five stars from me.',
      'Thank you for a wonderful stay.',
      'Totally worth it.',
      'Recommended to everyone.',
    ],
  },
  learning: {
    openings: [
      'Very happy with {biz}.',
      'Great learning experience at {biz}.',
      '{biz} is one of the best {type}s in the area.',
      'Joined {biz} and it has been a wonderful experience.',
      'If you are looking for a good {type}, choose {biz}.',
      'So glad we chose {biz}.',
      'Really impressed with the team at {biz}.',
      'Highly satisfied with {biz}.',
    ],
    bodies: [
      'The teachers are patient, friendly and explain everything clearly.',
      'You can see real progress week after week.',
      'The environment is positive, safe and well organised.',
      'Timings are flexible and the fees are reasonable.',
      'They give personal attention to every student.',
      'Facilities are clean and well maintained.',
      'Learning here feels fun and motivating.',
      'Communication from the team is regular and helpful.',
    ],
    topicBodies: [
      'The {topic} is excellent.',
      'I really appreciate the {topic}.',
      'Special mention for the {topic}.',
      'What stands out most is the {topic}.',
    ],
    closings: [
      'Highly recommended!',
      'Thank you to the whole team.',
      'Five stars from me.',
      'Recommended to every parent and student.',
      'Keep up the great work!',
      'Totally worth it.',
    ],
  },
};

const pick = <T,>(items: T[]) => items[Math.floor(Math.random() * items.length)];

function plural(noun: string): string {
  if (/s$/i.test(noun)) return noun;
  if (/[^aeiou]y$/i.test(noun)) return noun.slice(0, -1) + 'ies';
  return noun + 's';
}

/**
 * Ready-to-post review suggestions for any business type.
 * With a topic, most suggestions mention it.
 */
export function universalReviews(count: number, businessName: string, rawCategory: string, topic = '', exclude: string[] = []): string[] {
  const family = resolveFamily(rawCategory);
  const archetype = family ? family.archetype : guessArchetype(rawCategory);
  const noun = typeNoun(rawCategory);
  const parts = FRAGMENTS[archetype];
  const topicText = topic.trim().toLowerCase();
  const out = new Set<string>();
  const seen = new Set(exclude);
  const target = Math.max(count, 1);

  for (let attempt = 0; out.size < target && attempt < target * 40; attempt++) {
    const sentences = [pick(parts.openings)];
    const useTopic = topicText && topicText !== 'overall experience' && (out.size % 3 !== 2);
    if (useTopic) sentences.push(pick(parts.topicBodies));
    sentences.push(pick(parts.bodies));
    if (!useTopic && Math.random() > 0.5) sentences.push(pick(parts.bodies));
    sentences.push(pick(parts.closings));
    const text = Array.from(new Set(sentences)).join(' ')
      .replace(/\{biz\}/g, businessName)
      .replace(/\{type\}s/g, plural(noun))
      .replace(/\{type\}/g, noun)
      .replace(/\{topic\}/g, topicText);
    if (!seen.has(text)) out.add(text);
  }
  return Array.from(out).slice(0, count);
}
