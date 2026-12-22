/**
 * Fictional orders for trying the app without a file. Deliberately imperfect
 * (blanks, duplicates, one outlier) so the overview has something to find.
 */
const REGIONS = ['North', 'South', 'East', 'West'];
const PRODUCTS = [
    { name: 'Desk Lamp', category: 'Office', price: 34.5 },
    { name: 'Notebook Set', category: 'Office', price: 12 },
    { name: 'Travel Mug', category: 'Kitchen', price: 18.75 },
    { name: 'French Press', category: 'Kitchen', price: 42 },
    { name: 'Yoga Mat', category: 'Fitness', price: 29 },
    { name: 'Water Bottle', category: 'Fitness', price: 16.25 },
];
const CUSTOMERS = ['Ava Reed', 'Liam Ortiz', 'Noah Kim', 'Mia Patel', 'Zoe Grant', 'Eli Novak', 'Ivy Chen', 'Omar Haddad'];
const STATUSES = ['Delivered', 'Delivered', 'Delivered', 'Shipped', 'Returned'];
const ROW_COUNT = 120;

export const SAMPLE_TABLE_NAME = 'sample_orders';

// Small seeded generator so the sample is identical on every load.
function createRandom(seed) {
    let state = seed;
    return () => {
        state = (state * 1664525 + 1013904223) % 4294967296;
        return state / 4294967296;
    };
}

export function createSampleData() {
    const random = createRandom(7);
    const pick = (list) => list[Math.floor(random() * list.length)];

    const rows = Array.from({ length: ROW_COUNT }, (_, i) => {
        const product = pick(PRODUCTS);
        const customer = pick(CUSTOMERS);
        const quantity = i === 57 ? 60 : 1 + Math.floor(random() * 5);
        const date = new Date(Date.UTC(2025, 0, 4 + i * 3));
        return {
            order_id: String(1001 + i),
            order_date: date.toISOString().slice(0, 10),
            customer,
            email: i % 17 === 5 ? '' : `${customer.toLowerCase().replace(' ', '.')}@example.com`,
            region: pick(REGIONS),
            category: product.category,
            product: product.name,
            quantity: String(quantity),
            unit_price: product.price.toFixed(2),
            revenue: (product.price * quantity).toFixed(2),
            status: pick(STATUSES),
        };
    });
    return [...rows, { ...rows[20] }, { ...rows[73] }];
}
