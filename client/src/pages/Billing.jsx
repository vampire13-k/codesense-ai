import { useState } from "react";
import { useSelector, useDispatch } from "react-redux";
import { useNavigate } from "react-router-dom";
import api from "../services/api";
import { store } from "../store/store";
import { setCredentials } from "../store/authSlice";

const PLANS = [
  {
    id: "free",
    name: "Free",
    price: "₹0",
    period: "forever",
    description: "Get started with basic code reviews",
    features: [
      "5 manual reviews / month",
      "1 repo connected",
      "Basic issue detection",
      "30-day history",
    ],
    cta: "Current plan",
    disabled: true,
    highlight: false,
  },
  {
    id: "pro",
    name: "Pro",
    price: "₹499",
    period: "per month",
    description: "For serious developers who want to grow",
    features: [
      "Unlimited manual reviews",
      "10 repos + PR auto-review",
      "Growth tracker + mentor AI",
      "Slack + webhook alerts",
      "Security scanner",
    ],
    cta: "Upgrade to Pro",
    disabled: false,
    highlight: true,
  },
  {
    id: "team",
    name: "Team",
    price: "₹1,999",
    period: "per month",
    description: "For teams who want to ship better code",
    features: [
      "Everything in Pro",
      "Up to 10 members",
      "Team health dashboard",
      "Custom rule engine",
      "Priority support",
    ],
    cta: "Upgrade to Team",
    disabled: false,
    highlight: false,
  },
];

const Billing = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(null);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);
  const { user } = useSelector((state) => state.auth);

  const handleUpgrade = async (plan) => {
    try {
      setLoading(plan);
      setError(null);
      setSuccess(null);

      const { data } = await api.post("/billing/create-order", { plan });

      const options = {
        key: data.keyId,
        amount: data.amount,
        currency: data.currency,
        order_id: data.orderId,
        name: "CodeSense AI",
        description: `${plan.charAt(0).toUpperCase() + plan.slice(1)} Plan`,
        prefill: {
          email: user?.email || "",
          name: user?.name || "",
        },
        theme: { color: "#7c3aed" },
        handler: async (response) => {
          try {
            await api.post("/billing/verify", {
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
              plan,
            });
            dispatch(
              setCredentials({
                user: { ...user, plan },
                accessToken: store.getState().auth.accessToken,
              }),
            );
            setSuccess(`Successfully upgraded to ${plan} plan!`);
          } catch {
            setError("Payment verification failed. Please contact support.");
          }
        },
      };

      const rzp = new window.Razorpay(options);
      rzp.open();
    } catch (error) {
      setError(error.response?.data?.message || "Failed to create order");
    } finally {
      setLoading(null);
    }
  };

  return (
    <div className="min-h-screen bg-gray-950">
      {/* Navbar */}
      <nav className="border-b border-gray-800 bg-gray-900 px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <button
            onClick={() => navigate("/dashboard")}
            className="flex items-center gap-2 text-gray-400 hover:text-white transition-colors text-sm"
          >
            <svg
              className="w-4 h-4"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M15 19l-7-7 7-7"
              />
            </svg>
            Back
          </button>
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 bg-violet-600 rounded-lg flex items-center justify-center">
              <svg
                className="w-4 h-4 text-white"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4"
                />
              </svg>
            </div>
            <span className="text-white font-semibold">Billing</span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-gray-500 text-sm">Current plan:</span>
          <span className="text-violet-400 text-sm font-medium capitalize">
            {user?.plan || "free"}
          </span>
        </div>
      </nav>

      <div className="max-w-5xl mx-auto px-6 py-12">
        {/* Header */}
        <div className="text-center mb-12">
          <h1 className="text-3xl font-semibold text-white mb-3">
            Simple, transparent pricing
          </h1>
          <p className="text-gray-400">
            Upgrade your plan to unlock more reviews, repos, and team features
          </p>
        </div>

        {/* Alerts */}
        {error && (
          <div className="bg-red-500/10 border border-red-500/20 text-red-400 text-sm px-4 py-3 rounded-xl mb-8 text-center">
            {error}
          </div>
        )}
        {success && (
          <div className="bg-green-500/10 border border-green-500/20 text-green-400 text-sm px-4 py-3 rounded-xl mb-8 text-center">
            {success}
          </div>
        )}

        {/* Plan cards */}
        <div className="grid grid-cols-3 gap-6">
          {PLANS.map((plan) => {
            const isCurrent = user?.plan === plan.id;
            const isLoading = loading === plan.id;

            return (
              <div
                key={plan.id}
                className={`relative bg-gray-900 border rounded-2xl p-6 flex flex-col ${
                  plan.highlight
                    ? "border-violet-500 shadow-lg shadow-violet-500/10"
                    : "border-gray-800"
                }`}
              >
                {/* Popular badge */}
                {plan.highlight && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                    <span className="bg-violet-600 text-white text-xs font-medium px-3 py-1 rounded-full">
                      Most popular
                    </span>
                  </div>
                )}

                {/* Plan header */}
                <div className="mb-6">
                  <h2 className="text-white font-semibold text-lg">
                    {plan.name}
                  </h2>
                  <p className="text-gray-500 text-sm mt-1">
                    {plan.description}
                  </p>
                  <div className="mt-4 flex items-baseline gap-1">
                    <span className="text-3xl font-bold text-white">
                      {plan.price}
                    </span>
                    <span className="text-gray-500 text-sm">{plan.period}</span>
                  </div>
                </div>

                {/* Features */}
                <ul className="space-y-3 flex-1 mb-6">
                  {plan.features.map((feature, i) => (
                    <li key={i} className="flex items-start gap-2.5">
                      <svg
                        className="w-4 h-4 text-violet-400 mt-0.5 flex-shrink-0"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M5 13l4 4L19 7"
                        />
                      </svg>
                      <span className="text-gray-400 text-sm">{feature}</span>
                    </li>
                  ))}
                </ul>

                {/* CTA button */}
                <button
                  onClick={() =>
                    !plan.disabled && !isCurrent && handleUpgrade(plan.id)
                  }
                  disabled={plan.disabled || isCurrent || isLoading}
                  className={`w-full py-2.5 px-4 rounded-xl text-sm font-medium transition-colors ${
                    isCurrent
                      ? "bg-gray-800 text-gray-500 cursor-default"
                      : plan.highlight
                        ? "bg-violet-600 hover:bg-violet-500 text-white disabled:opacity-50"
                        : "bg-gray-800 hover:bg-gray-700 text-white disabled:opacity-50"
                  }`}
                >
                  {isLoading ? (
                    <span className="flex items-center justify-center gap-2">
                      <svg
                        className="w-4 h-4 animate-spin"
                        fill="none"
                        viewBox="0 0 24 24"
                      >
                        <circle
                          className="opacity-25"
                          cx="12"
                          cy="12"
                          r="10"
                          stroke="currentColor"
                          strokeWidth="4"
                        />
                        <path
                          className="opacity-75"
                          fill="currentColor"
                          d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
                        />
                      </svg>
                      Processing...
                    </span>
                  ) : isCurrent ? (
                    "Current plan"
                  ) : (
                    plan.cta
                  )}
                </button>
              </div>
            );
          })}
        </div>

        {/* Test mode notice */}
        <p className="text-center text-gray-600 text-xs mt-8">
          Razorpay test mode — use card 4111 1111 1111 1111, any future expiry,
          any CVV
        </p>
      </div>
    </div>
  );
};

export default Billing;
