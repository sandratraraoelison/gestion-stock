import { addToCart, cartTotal, CartLine, removeLine, setLineQuantity } from './cart';

const riz: CartLine = { productId: 'p1', name: 'Riz 5 kg', unit: 'sac', unitPrice: 18500, quantity: 0, stockQty: 3 };
const huile: CartLine = { productId: 'p2', name: 'Huile 1 L', unit: 'bouteille', unitPrice: 9500, quantity: 0, stockQty: 5 };

describe('panier de vente', () => {
  it('ajoute un produit et calcule le total', () => {
    const lines = addToCart([], riz);
    expect(lines).toHaveLength(1);
    expect(cartTotal(lines)).toBe(18500);
  });

  it('additionne les quantités sans dépasser le stock', () => {
    let lines = addToCart([], riz);
    lines = addToCart(lines, riz);
    lines = addToCart(lines, riz);
    lines = addToCart(lines, riz);
    expect(lines[0].quantity).toBe(3);
  });

  it('refuse un produit en rupture', () => {
    expect(addToCart([], { ...huile, stockQty: 0 })).toHaveLength(0);
  });

  it('borne la quantité au stock et retire une ligne à zéro', () => {
    let lines = addToCart([], riz);
    lines = addToCart(lines, huile);
    lines = setLineQuantity(lines, 'p1', 99);
    expect(lines[0].quantity).toBe(3);
    expect(cartTotal(lines)).toBe(3 * 18500 + 9500);
    lines = setLineQuantity(lines, 'p2', 0);
    expect(lines.map((l) => l.productId)).toEqual(['p1']);
  });

  it('retire une ligne', () => {
    const lines = addToCart(addToCart([], riz), huile);
    expect(removeLine(lines, 'p1')).toHaveLength(1);
  });
});
