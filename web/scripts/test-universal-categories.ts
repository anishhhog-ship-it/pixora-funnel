import assert from 'node:assert/strict';
import { BUSINESS_CATEGORIES, CATEGORY_REVIEW_TOPICS, getReviewTopics, usesUniversalCategory } from '../src/config/businessCategories';
import { resolveFamily, typeNoun, universalReviews } from '../src/config/universalCategories';
import { generateCombinatorialReviews } from '../src/data/reviewCombinator';

// Built-in categories keep their own topics, exactly as before.
for (const cfg of Object.values(BUSINESS_CATEGORIES)) {
  assert.equal(usesUniversalCategory(cfg.name), false, cfg.name);
  assert.deepEqual(getReviewTopics(cfg.name), CATEGORY_REVIEW_TOPICS[cfg.id] || CATEGORY_REVIEW_TOPICS.other, cfg.name);
}
assert.deepEqual(getReviewTopics('Pizza corner'), CATEGORY_REVIEW_TOPICS.restaurant, 'built-in keyword match unchanged');

// The Meta-ads case
assert.equal(resolveFamily('Home Decor')?.id, 'home-decor');
assert.equal(getReviewTopics('Home decor store')[1], 'Design & Collection');
assert.equal(typeNoun('Home decor'), 'home decor store');
assert.equal(resolveFamily('Tiles showroom')?.id, 'tiles');
assert.equal(resolveFamily('Barber shop'), null, 'bar is matched as a whole word only');
assert.equal(resolveFamily('Royal Driving School')?.id, 'driving-school', 'longest keyword wins');

const types = [
  'Home decor', 'Furniture showroom', 'Mobile repair', 'Laptop repair centre', 'AC repair', 'Optical shop', 'Shoe store', 'Book store',
  'Gift shop', 'Florist', 'Saree shop', 'Ladies tailor', 'Watch showroom', 'Cosmetics store', 'Tyre shop', 'Car showroom', 'Bike service',
  'Taxi service', 'Driving school', 'Laundry', 'Packers and movers', 'Pest control', 'Flex printing', 'Courier office', 'Digital marketing agency',
  'Interior designer', 'Civil contractor', 'Tiles showroom', 'Solar panel dealer', 'Insurance agent', 'Petrol pump', 'Gaming zone', 'Box cricket turf',
  'Cyber cafe', 'Tattoo studio', 'Coworking space', 'Fertilizer shop', 'Chicken shop', 'Dairy', 'Dry fruits store', 'Sweet shop', 'Ice cream parlour',
  'Juice center', 'Momos stall', 'Sports bar', 'Tiffin service', 'Multispeciality hospital', 'Pathology lab', 'Eye hospital', 'Girls PG',
  'Dance academy', 'Play school', 'Public school', 'Plumber', 'Yoga studio', 'Astrologer', 'Temple trust', 'NGO', 'Wedding photographer',
  'Water tank cleaning', 'Event decorators', 'Funeral services', 'Pet groomer', 'Bike rental', 'Car wash', 'Mehendi artist', 'Makeup artist',
  'Electrician', 'Carpenter', 'Locksmith', 'Real estate agent', 'Travel agency', 'Visa consultant', 'Immigration consultant', 'Chartered accountant',
  'Lawyer', 'Dentist', 'Skin clinic', 'Hair transplant', 'Physiotherapy centre', 'Ayurvedic clinic', 'Homeopathy', 'Veterinary clinic', 'Gym',
  'Crossfit box', 'Badminton academy', 'Swimming classes', 'Music school', 'Art gallery', 'Museum', 'Resort', 'Homestay', 'Guest house', 'Hostel',
  'Banquet hall', 'Marriage garden', 'Catering', 'Bakery', 'Cake shop', 'Chai tapri', 'Dhaba', 'Cloud kitchen', 'Biryani house', 'South Indian restaurant',
  'Supermarket', 'Kirana store', 'Medical store', 'Hardware store', 'Paint shop', 'Sanitary store', 'Electrical shop', 'Mobile accessories', 'Computer shop',
  'Jewellers', 'Perfume shop', 'Utensils shop', 'Sports shop', 'Clothing store', 'Kids wear', 'Lingerie store', 'Bag shop', 'Luggage store', 'Toy store',
  'Musical instruments', 'Cycle store', 'Scrap dealer', 'Glass and aluminium', 'Plywood dealer', 'Steel traders', 'Cement dealer', 'Granite',
  'Water purifier service', 'CCTV installation', 'Internet provider', 'Recharge shop', 'Photostat', 'Stamp vendor', 'Notary', 'Detective agency',
  'Security services', 'Manpower agency', 'Placement consultancy', 'Coaching centre', 'IELTS coaching', 'Computer training institute', 'Abacus classes',
  'Robotics lab', 'Library', 'Study centre', 'Daycare', 'Old age home', 'Rehab centre', 'Blood bank', 'Ambulance service', 'Diagnostic centre', 'MRI centre',
  'Pharmacy', 'Optometrist', 'Hearing aid centre', 'Dental lab', 'Spa', 'Massage centre', 'Nail art studio', 'Barber shop', 'Unisex salon', 'Bridal studio',
  'Photo studio', 'Video production', 'Recording studio', 'Printing press', 'Publisher', 'Newspaper agency', 'Advertising agency', 'Event management',
  'DJ services', 'Tent house', 'Florist shop', 'Gardening services', 'Landscaping', 'Borewell services', 'Pest management', 'House cleaning',
  'Sofa cleaning', 'Car detailing', 'Bike garage', 'Truck transport', 'Bus service', 'Auto parts', 'Battery dealer', 'Inverter shop', 'Solar company',
  'Handicraft emporium', 'Carpet showroom', 'Curtain shop', 'Mattress store', 'Lighting store', 'Pottery studio', 'Candle maker', 'Organic farm', 'Honey store', 'Tea estate', 'Wine shop', 'Pan shop',
];
assert.ok(types.length >= 200, `need 200 types, have ${types.length}`);

for (const type of types) {
  const topics = getReviewTopics(type);
  assert.ok(topics.length >= 5, `${type}: topics`);
  const reviews = generateCombinatorialReviews(3, 'Sharma Ji', type, topics[0]);
  assert.equal(reviews.length, 3, `${type}: 3 reviews`);
  for (const review of reviews) {
    if (usesUniversalCategory(type)) assert.ok(review.includes('Sharma Ji'), `${type}: names the business`);
    assert.ok(!/\{(biz|type|topic)\}/.test(review), `${type}: no leftover placeholder: ${review}`);
    assert.ok(!/\b(storesstore|ss\b|undefined|null)/.test(review), `${type}: clean text: ${review}`);
    assert.ok(review.length > 40 && review.length < 400, `${type}: sensible length`);
  }
}

// Plurals read naturally
const sample = universalReviews(40, 'Kids Corner', 'Sports academy', 'Coaching Quality').join(' ');
assert.ok(!/academys|preschools?s/.test(sample), 'plural of academy');

console.log(`universal categories: ok (${types.length} business types)`);
