import FeatureCard from "./FeatureCard";
import { BoxIcon, CartIcon, ReceiptIcon, ShieldIcon } from "../ui/Icons";

// Each point maps to something the backend actually supports.
const FEATURES = [
  {
    icon: <ShieldIcon size={22} />,
    title: "Secure sign-in",
    description: "Hashed passwords and token-based sessions.",
  },
  {
    icon: <CartIcon size={22} />,
    title: "Simple shopping",
    description: "A personal cart and one-page checkout.",
  },
  {
    icon: <ReceiptIcon size={22} />,
    title: "Order tracking",
    description: "Every order has a status you can follow.",
  },
  {
    icon: <BoxIcon size={22} />,
    title: "Accurate stock",
    description: "Stock is checked at cart and at checkout.",
  },
];

/** Compact trust strip shown directly under the hero. */
export default function WhyChooseUs() {
  return (
    <section className="trust" aria-label="Why shop with us">
      <ul className="container trust__list">
        {FEATURES.map((feature) => (
          <li key={feature.title}>
            <FeatureCard {...feature} />
          </li>
        ))}
      </ul>
    </section>
  );
}
