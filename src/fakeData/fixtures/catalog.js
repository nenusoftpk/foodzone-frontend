export const FLOORS = [["Ground Floor", "GF", 12], ["First Floor", "FF", 8], ["Family Hall", "FH", 6], ["Rooftop", "RT", 4]];
export const CATEGORIES = ["Fast Food", "Burgers", "Pizza", "Sandwiches", "Shawarma", "Karahi", "Handi & Qorma", "Nihari", "Fish & Seafood", "BBQ", "Biryani & Rice", "Daal & Vegetables", "Chinese Food", "Breakfast", "Naan & Roti", "Salads & Raita", "Drinks", "Tea & Coffee", "Desserts", "Family Deals"];
const STATION = { "Fast Food": "Fast Food", Burgers: "Fast Food", Pizza: "Fast Food", Sandwiches: "Fast Food", Shawarma: "Fast Food", Karahi: "Karahi", "Handi & Qorma": "Pakistani Food", Nihari: "Pakistani Food", "Fish & Seafood": "Fish", BBQ: "BBQ", "Biryani & Rice": "Pakistani Food", "Daal & Vegetables": "Pakistani Food", "Chinese Food": "Fast Food", Breakfast: "Pakistani Food", "Naan & Roti": "Pakistani Food", "Salads & Raita": "Pakistani Food", Drinks: "Drinks", "Tea & Coffee": "Drinks", Desserts: "Desserts", "Family Deals": "Fast Food" };
export const stationOf = (cat) => STATION[cat] || "Pakistani Food";
export const STATIONS = ["Fast Food", "BBQ", "Pakistani Food", "Karahi", "Fish", "Drinks", "Desserts"];
// [name, category, estimated purchase price, selling price, variants?]
export const ITEMS = [
  ["Zinger Burger", "Burgers", 300, 500], ["Chicken Burger", "Burgers", 220, 380], ["Beef Burger", "Burgers", 280, 480], ["Double Patty Burger", "Burgers", 380, 650],
  ["French Fries", "Fast Food", 90, 220], ["Chicken Nuggets (6)", "Fast Food", 180, 380], ["Loaded Fries", "Fast Food", 170, 400], ["Hot Wings (6)", "Fast Food", 200, 420],
  ["Chicken Tikka Pizza", "Pizza", 0, 0, [["Small", 350, 650], ["Medium", 550, 1100], ["Large", 800, 1600]]], ["Fajita Pizza", "Pizza", 0, 0, [["Small", 360, 680], ["Medium", 580, 1150], ["Large", 830, 1650]]], ["Pepperoni Pizza", "Pizza", 0, 0, [["Small", 400, 750], ["Medium", 620, 1250], ["Large", 900, 1800]]],
  ["Club Sandwich", "Sandwiches", 250, 450], ["Chicken Sandwich", "Sandwiches", 180, 350], ["Zinger Shawarma", "Shawarma", 140, 300], ["Chicken Shawarma", "Shawarma", 120, 250], ["Platter Shawarma", "Shawarma", 260, 520],
  ["Chicken Karahi", "Karahi", 0, 0, [["Half", 650, 1000], ["Full", 1200, 1800]]], ["Mutton Karahi", "Karahi", 0, 0, [["Half", 1300, 1900], ["Full", 2500, 3600]]], ["Beef Karahi", "Karahi", 0, 0, [["Half", 800, 1200], ["Full", 1500, 2200]]], ["Namkeen Gosht", "Karahi", 0, 0, [["Half", 1400, 2000], ["Full", 2600, 3800]]],
  ["Chicken Handi", "Handi & Qorma", 0, 0, [["Half", 600, 950], ["Full", 1100, 1700]]], ["Chicken Qorma", "Handi & Qorma", 420, 750], ["Mutton Qorma", "Handi & Qorma", 800, 1300], ["Haleem", "Handi & Qorma", 220, 400],
  ["Beef Nihari", "Nihari", 380, 650], ["Mutton Nihari", "Nihari", 650, 1000], ["Paya", "Nihari", 350, 600],
  ["Fried Fish (per kg)", "Fish & Seafood", 1400, 2200], ["Grilled Fish (per kg)", "Fish & Seafood", 1500, 2400], ["Fish Finger (6)", "Fish & Seafood", 350, 650], ["Fried Prawns", "Fish & Seafood", 900, 1500],
  ["Chicken Tikka Leg", "BBQ", 220, 400], ["Chicken Tikka Chest", "BBQ", 240, 420], ["Seekh Kebab (4)", "BBQ", 280, 520], ["Malai Boti", "BBQ", 330, 600], ["Chapli Kebab (2)", "BBQ", 200, 380], ["Reshmi Kebab", "BBQ", 300, 550], ["Mutton Chops", "BBQ", 700, 1200],
  ["Chicken Biryani", "Biryani & Rice", 180, 350], ["Beef Biryani", "Biryani & Rice", 260, 450], ["Chicken Pulao", "Biryani & Rice", 170, 330], ["Plain Rice", "Biryani & Rice", 80, 180], ["Egg Fried Rice", "Biryani & Rice", 150, 320],
  ["Daal Mash", "Daal & Vegetables", 120, 280], ["Daal Chana", "Daal & Vegetables", 110, 260], ["Mixed Vegetable", "Daal & Vegetables", 140, 300], ["Palak Paneer", "Daal & Vegetables", 190, 380],
  ["Chicken Chowmein", "Chinese Food", 200, 420], ["Chicken Manchurian", "Chinese Food", 320, 650], ["Hot & Sour Soup", "Chinese Food", 120, 300], ["Chicken Corn Soup", "Chinese Food", 110, 280],
  ["Halwa Puri", "Breakfast", 140, 320], ["Anda Paratha", "Breakfast", 100, 220], ["Aloo Paratha", "Breakfast", 80, 180], ["Chana Puri", "Breakfast", 120, 260],
  ["Naan", "Naan & Roti", 18, 40], ["Roghni Naan", "Naan & Roti", 30, 70], ["Tandoori Roti", "Naan & Roti", 12, 30], ["Garlic Naan", "Naan & Roti", 35, 90],
  ["Green Salad", "Salads & Raita", 60, 150], ["Raita", "Salads & Raita", 40, 100], ["Kachumber Salad", "Salads & Raita", 50, 130],
  ["Soft Drink", "Drinks", 55, 120], ["Mint Lemonade", "Drinks", 60, 200], ["Fresh Juice", "Drinks", 120, 300], ["Mineral Water", "Drinks", 40, 90], ["Mango Shake", "Drinks", 150, 320],
  ["Doodh Patti Chai", "Tea & Coffee", 35, 120], ["Kashmiri Chai", "Tea & Coffee", 70, 220], ["Coffee", "Tea & Coffee", 90, 280], ["Sweet Lassi", "Tea & Coffee", 80, 200],
  ["Gulab Jamun (2)", "Desserts", 70, 180], ["Kheer", "Desserts", 90, 220], ["Ice Cream Scoop", "Desserts", 60, 150], ["Gajar Halwa", "Desserts", 110, 260],
  ["Family Deal 1", "Family Deals", 1500, 2400], ["Family Deal 2", "Family Deals", 2400, 3600], ["BBQ Platter Deal", "Family Deals", 2800, 4200],
];
export const ADDONS = [{ name: "Extra Cheese", cost: 40, price: 100 }, { name: "Raita", cost: 25, price: 60 }, { name: "Extra Naan", cost: 18, price: 40 }, { name: "Extra Sauce", cost: 15, price: 50 }];
export const ADDON_CATS = ["Burgers", "Pizza", "Fast Food", "Sandwiches", "Shawarma", "Biryani & Rice", "BBQ"];
export const CUSTOMER_NAMES = ["Ahmed Raza", "Bilal Mehmood", "Ali Khan", "Sara Malik", "Usman Ghani", "Hina Tariq", "Hamza Sheikh", "Zainab Fatima", "Kamran Akmal", "Nadia Iqbal", "Faisal Butt", "Ayesha Siddiqui", "Imran Hashmi", "Rabia Noor", "Tahir Mehmood", "Sana Javed", "Waqas Ahmad", "Mariam Bibi", "Shahid Afridi", "Farah Naz"];
export const AREAS = ["Johar Town", "Gulberg", "DHA Phase 5", "Model Town", "Bahria Town", "Iqbal Town", "Wapda Town", "Cantt"];
export const EMPLOYEES = [
  ["Ali Hassan", "Manager", "monthly", 80000], ["Ayesha Cashier", "Cashier", "monthly", 40000, "cashier"], ["Rizwan Ahmed", "Cashier", "monthly", 38000],
  ["Ahmed Waiter", "Waiter", "monthly", 30000, "waiter"], ["Usman Waiter", "Waiter", "monthly", 30000], ["Bilal Waiter", "Waiter", "monthly", 28000], ["Hamid Waiter", "Waiter", "daily", 1100],
  ["Chef Tanveer", "Chef", "monthly", 70000], ["Chef Shafiq", "Chef", "monthly", 60000], ["Imtiaz Kitchen", "Kitchen Staff", "monthly", 35000, "kitchen"],
  ["Rider Ali", "Delivery Rider", "monthly", 32000, "rider"], ["Rider Hamza", "Delivery Rider", "monthly", 32000], ["Jameel Cleaner", "Cleaner", "monthly", 25000], ["Sadia Accountant", "Accountant", "monthly", 55000],
];
export const INVENTORY = [["Chicken", "Meat", "kg", 60, 25, 520], ["Mutton", "Meat", "kg", 30, 12, 1900], ["Beef", "Meat", "kg", 35, 15, 1100], ["Fish", "Meat", "kg", 25, 10, 800], ["Basmati Rice", "Grains", "kg", 80, 30, 280], ["Flour", "Grains", "kg", 100, 40, 110], ["Cooking Oil", "Oil", "litre", 40, 50, 480], ["Spices Mix", "Spices", "kg", 15, 6, 900], ["Tomatoes", "Vegetables", "kg", 20, 15, 120], ["Onions", "Vegetables", "kg", 40, 20, 90], ["Burger Buns", "Bakery", "piece", 200, 100, 25], ["Cheese", "Dairy", "kg", 12, 6, 1400], ["Packing Boxes", "Packing", "piece", 500, 300, 18], ["Soft Drink Cans", "Beverages", "piece", 150, 100, 70]];
export const SUPPLIERS = [["Fresh Meat Co", "Ghulam Rasool"], ["City Foods", "Naveed Ali"], ["Lahore Vegetable Mandi", "Haji Akram"], ["Al-Madina Grocery", "Tariq Mehmood"], ["Pak Packaging", "Rashid Khan"], ["Daily Dairy", "Salman Butt"]];
