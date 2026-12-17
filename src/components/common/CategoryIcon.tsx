import React from 'react';
import {
  Sun,
  UtensilsCrossed,
  Flame,
  Coffee,
  ShoppingBasket,
  Car,
  ShoppingBag,
  Tag,
} from 'lucide-react-native';
import { colors } from '../../theme';

export interface CategoryVisual {
  Icon: React.ComponentType<{ color?: string; size?: number; strokeWidth?: number }>;
  color: string;
}

/**
 * Resolves a semantic Lucide vector icon + color for an expense category name.
 * Replaces platform-inconsistent emojis with scalable vector icons.
 */
export const getCategoryVisual = (
  categoryName?: string | null,
  customColor?: string | null
): CategoryVisual => {
  const normalized = (categoryName || '').toLowerCase();

  if (normalized.includes('sáng') || normalized.includes('breakfast')) {
    return { Icon: Sun, color: customColor || colors.categories.breakfast };
  }
  if (normalized.includes('trưa') || normalized.includes('lunch') || normalized.includes('cơm')) {
    return { Icon: UtensilsCrossed, color: customColor || colors.categories.lunch };
  }
  if (normalized.includes('tối') || normalized.includes('dinner') || normalized.includes('nhậu') || normalized.includes('lẩu')) {
    return { Icon: Flame, color: customColor || colors.categories.dinner };
  }
  if (normalized.includes('cà phê') || normalized.includes('cafe') || normalized.includes('trà') || normalized.includes('coffee')) {
    return { Icon: Coffee, color: customColor || colors.categories.coffee };
  }
  if (normalized.includes('chợ') || normalized.includes('siêu thị') || normalized.includes('grocery')) {
    return { Icon: ShoppingBasket, color: customColor || colors.categories.groceries };
  }
  if (normalized.includes('di chuyển') || normalized.includes('xăng') || normalized.includes('xe') || normalized.includes('transport')) {
    return { Icon: Car, color: customColor || colors.categories.transport };
  }
  if (normalized.includes('mua sắm') || normalized.includes('shopping')) {
    return { Icon: ShoppingBag, color: customColor || colors.categories.shopping };
  }

  return { Icon: Tag, color: customColor || colors.primary };
};

interface CategoryIconProps {
  name?: string | null;
  color?: string | null;
  size?: number;
  strokeWidth?: number;
}

export const CategoryIcon: React.FC<CategoryIconProps> = ({
  name,
  color,
  size = 16,
  strokeWidth = 2.1,
}) => {
  const visual = getCategoryVisual(name, color);
  const IconComponent = visual.Icon;
  return <IconComponent color={color || visual.color} size={size} strokeWidth={strokeWidth} />;
};
