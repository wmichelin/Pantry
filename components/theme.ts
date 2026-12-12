import { Platform } from "react-native";

export const colors = {
  paper: "#faf8f1",
  ink: "#19382e",
  pine: "#164c3e",
  green: "#20654e",
  muted: "#586962",
  mint: "#e5f2e9",
  border: "#d7dfd7",
  accent: "#ffcc75",
  danger: "#ac352a",
};
export const serif = Platform.select({
  web: "Georgia, 'Times New Roman', serif",
  ios: "Georgia",
  default: "serif",
});
