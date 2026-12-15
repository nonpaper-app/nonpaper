import { Anchor, Baby, Bed, Bird, Car, Cat, Church, CloudRain, Coffee, Crown, Dog, Drama, Flame, Flag, Gem, Ghost, Heart, House, Key, Leaf, Lightbulb, Mail, Moon, Music, Phone, Plane, Puzzle, Rocket, Ship, Skull, Snowflake, Star, Sun, Sword, TrainFront, Trees, TriangleAlert, Wine, type LucideIcon } from "lucide-react";

/** Icons the writer can give an item in the binder. The keys are saved in the project: never rename one. */
export const nodeIcons: Record<string, LucideIcon> = {
  star: Star, heart: Heart, flag: Flag, alert: TriangleAlert, idea: Lightbulb, puzzle: Puzzle, key: Key, gem: Gem,
  house: House, bed: Bed, church: Church, trees: Trees, leaf: Leaf, flame: Flame, rain: CloudRain, snow: Snowflake,
  sun: Sun, moon: Moon, ship: Ship, anchor: Anchor, train: TrainFront, car: Car, plane: Plane, rocket: Rocket,
  mail: Mail, phone: Phone, music: Music, theatre: Drama, coffee: Coffee, wine: Wine, sword: Sword, crown: Crown,
  skull: Skull, ghost: Ghost, cat: Cat, dog: Dog, bird: Bird, child: Baby,
};
