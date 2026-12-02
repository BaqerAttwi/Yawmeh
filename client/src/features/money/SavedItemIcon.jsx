import React from 'react';
import { Car, Coffee, HeartPulse, Home, Receipt, ShoppingBag, ShoppingBasket } from 'lucide-react';

const categoryIcons = new Map([
  ['food', ShoppingBasket],
  ['food & drinks', ShoppingBasket],
  ['groceries', ShoppingBasket],
  ['dining out', ShoppingBasket],
  ['coffee', Coffee],
  ['cafe', Coffee],
  ['café', Coffee],
  ['health', HeartPulse],
  ['transport', Car],
  ['bills', Receipt],
  ['home', Home],
  ['housing', Home],
  ['shopping', ShoppingBag],
]);

export function SavedItemIcon({ category, size }) {
  const Icon = categoryIcons.get(category?.trim().toLowerCase()) || ShoppingBag;
  return <Icon size={size} aria-hidden="true" />;
}
