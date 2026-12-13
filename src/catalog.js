export const groups = {
  Tops: [
    "T-shirt",
    "Button-down shirt",
    "Polo shirt",
    "Tank top",
    "Sweater",
    "Hoodie",
    "Sweatshirt",
    "Blouse",
    "Jersey",
  ],
  Bottoms: [
    "Jeans",
    "Chinos",
    "Shorts",
    "Sweatpants",
    "Dress pants",
    "Skirt",
    "Leggings",
    "Cargo pants",
  ],
  Layers: [
    "Denim jacket",
    "Leather jacket",
    "Blazer",
    "Rain jacket",
    "Winter coat",
    "Cardigan",
    "Vest",
    "Light jacket",
  ],
  Shoes: [
    "Sneakers",
    "Boots",
    "Loafers",
    "Sandals",
    "Dress shoes",
    "Running shoes",
    "Rain boots",
  ],
  Accessories: [
    "Baseball cap",
    "Beanie",
    "Watch",
    "Belt",
    "Scarf",
    "Sunglasses",
    "Eyeglasses",
    "Bag",
    "Necklace",
  ],
  "One-piece": ["Dress", "Jumpsuit"],
};
export const colors = [
  "Black",
  "White",
  "Gray",
  "Cream",
  "Beige",
  "Brown",
  "Blue",
  "Navy",
  "Green",
  "Olive",
  "Red",
  "Orange",
  "Yellow",
  "Pink",
  "Purple",
  "Multicolor",
];
export const types = Object.values(groups).flat();
export const group = (type) =>
  Object.keys(groups).find((g) => groups[g].includes(type));
export function defaults(type) {
  const warm = [
    "Winter coat",
    "Sweater",
    "Hoodie",
    "Boots",
    "Beanie",
    "Scarf",
    "Sweatshirt",
    "Cardigan",
    "Leather jacket",
    "Sweatpants",
  ];
  const light = [
    "Tank top",
    "Shorts",
    "Sandals",
    "T-shirt",
    "Skirt",
    "Polo shirt",
    "Dress",
    "Sunglasses",
    "Eyeglasses",
  ];
  return {
    weight: warm.includes(type)
      ? "Warm"
      : light.includes(type)
        ? "Light"
        : "Medium",
    rain: ["Rain jacket", "Rain boots"].includes(type),
  };
}
