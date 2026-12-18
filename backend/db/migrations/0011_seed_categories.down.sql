-- 0011 down: remove the seeded demo taxonomy. Attribute definitions cascade
-- with their categories, but delete them explicitly first for clarity. Child
-- categories must be removed before parents (parent_id ON DELETE RESTRICT).

DELETE FROM category_attribute_definitions d
USING categories c
WHERE d.category_id = c.id
  AND c.slug IN (
    'electronics','phones','clothing','footwear','accessories','groceries',
    'packaged-food','furniture','household','personal-care','agricultural','beauty',
    'computers','audio','cameras','smartphones','feature-phones','phone-accessories',
    'menswear','womenswear','kidswear','bags','jewelry','watches',
    'pantry-staples','beverages','dairy-eggs','snacks-confectionery',
    'canned-preserved','bakery-packaged','seating','tables-desks','storage',
    'bedroom','cleaning','kitchenware','home-decor','hygiene','hair-care',
    'oral-care','fresh-produce','roots-tubers','livestock-products',
    'skincare','makeup','fragrance'
  );

DELETE FROM categories
WHERE slug IN (
  'computers','audio','cameras','smartphones','feature-phones','phone-accessories',
  'menswear','womenswear','kidswear','bags','jewelry','watches',
  'pantry-staples','beverages','dairy-eggs','snacks-confectionery',
  'canned-preserved','bakery-packaged','seating','tables-desks','storage',
  'bedroom','cleaning','kitchenware','home-decor','hygiene','hair-care',
  'oral-care','fresh-produce','roots-tubers','livestock-products',
  'skincare','makeup','fragrance'
);

DELETE FROM categories
WHERE slug IN (
  'electronics','phones','clothing','footwear','accessories','groceries',
  'packaged-food','furniture','household','personal-care','agricultural','beauty'
);
