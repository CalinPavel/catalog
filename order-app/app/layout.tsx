import "bootstrap/dist/css/bootstrap.min.css";
import { ReactNode } from "react";

export const metadata = {
  title: "Manifest de depozit",
  description: "Demo serverless: API Gateway + Lambda + SQS + DynamoDB",
};

export default function RootLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <html lang="ro">
      <body>{children}</body>
    </html>
  );
}