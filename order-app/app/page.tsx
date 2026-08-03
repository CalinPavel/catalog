"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Alert,
  Badge,
  Button,
  Card,
  Col,
  Container,
  Form,
  InputGroup,
  ListGroup,
  Navbar,
  Row,
  Spinner,
  Stack,
  Toast,
  ToastContainer,
} from "react-bootstrap";

import { API_URL } from "../lib/config";

type Product = {
  pk: string;
  name: string;
  category: string;
  quantity: number;
};

type OrderItem = {
  product_id: string;
  quantity: number;
};

type Order = {
  pk: string;
  status: string;
  items: OrderItem[] | string;
  reason?: string;
  createdAt?: string;
};

type Notice = { variant: string; text: string } | null;

function StatusBadge({ status }: { status: string }) {
  const map: Record<string, { bg: string; label: string }> = {
    CONFIRMED: { bg: "success", label: "Confirmed" },
    REJECTED: { bg: "danger", label: "Rejected" },
  };
  const s = map[status] || { bg: "secondary", label: status };
  return <Badge bg={s.bg}>{s.label}</Badge>;
}

export default function Home() {
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [cart, setCart] = useState<Record<string, number>>({});
  const [form, setForm] = useState({ name: "", category: "", quantity: "" });
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState<Notice>(null);

  const say = (variant: string, text: string) => setNotice({ variant, text });

  const call = useCallback(async (path: string, options?: RequestInit) => {
    const res = await fetch(API_URL + path, options);
    const data = await res.json().catch(() => ({}));
    if (!res.ok && res.status !== 202) {
      throw new Error(data.error || `HTTP ${res.status}`);
    }
    return data;
  }, []);

  const loadProducts = useCallback(async () => {
    setBusy("products");
    try {
      const data = await call("/products");
      setProducts(data.products || []);
    } catch (e) {
      say("danger", `Could not load products: ${(e as Error).message}`);
    } finally {
      setBusy("");
    }
  }, [call]);

  const loadOrders = useCallback(async () => {
    setBusy("orders");
    try {
      const data = await call("/orders");
      const sorted = [...(data.orders || [])].sort((a: Order, b: Order) =>
        (b.createdAt || "").localeCompare(a.createdAt || "")
      );
      setOrders(sorted);
    } catch (e) {
      say("danger", `Could not load orders: ${(e as Error).message}`);
    } finally {
      setBusy("");
    }
  }, [call]);

  useEffect(() => {
    if (API_URL) {
      loadProducts();
      loadOrders();
    }
  }, [loadProducts, loadOrders]);

  const createProduct = async () => {
    const qty = parseInt(form.quantity, 10);
    if (!form.name || !form.category || isNaN(qty) || qty < 0) {
      say("warning", "Fill in name, category, and a quantity ≥ 0.");
      return;
    }
    setBusy("create");
    try {
      await call("/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.name,
          category: form.category,
          quantity: qty,
        }),
      });
      setForm({ name: "", category: "", quantity: "" });
      say("success", "Product added to stock.");
      await loadProducts();
    } catch (e) {
      say("danger", `Create failed: ${(e as Error).message}`);
    } finally {
      setBusy("");
    }
  };

  const setQty = (pk: string, qty: number) =>
    setCart((c) => {
      const next = { ...c };
      if (qty <= 0) delete next[pk];
      else next[pk] = qty;
      return next;
    });

  const publishOrder = async () => {
    const items = Object.entries(cart).map(([product_id, quantity]) => ({
      product_id,
      quantity,
    }));
    if (!items.length) {
      say("warning", "Add at least one product to the order.");
      return;
    }
    setBusy("publish");
    try {
      const data = await call("/publish", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items }),
      });
      setCart({});
      say("success", `Order ${String(data.order_id).slice(0, 8)}… sent to the queue.`);
      // SQS + the consumer need a few seconds
      setTimeout(() => {
        loadOrders();
        loadProducts();
      }, 4000);
    } catch (e) {
      say("danger", `Send failed: ${(e as Error).message}`);
    } finally {
      setBusy("");
    }
  };

  const cartCount = Object.values(cart).reduce((a, b) => a + b, 0);
  const productName = (id: string) =>
    products.find((p) => p.pk === id)?.name || String(id).slice(0, 8) + "…";

  return (
    <div className="bg-light min-vh-100">
      <Navbar bg="dark" data-bs-theme="dark" className="mb-4">
        <Container fluid="lg">
          <Navbar.Brand className="fw-bold">Warehouse</Navbar.Brand>
        </Container>
      </Navbar>

      <Container fluid="lg">
        <Row className="g-4">
          {/* ------------------------------------------------- Stock */}
          <Col xs={12} lg={6}>
            <Card className="shadow-sm">
              <Card.Header className="d-flex justify-content-between align-items-center">
                <span className="fw-bold">Stock</span>
                <Button
                  size="sm"
                  variant="outline-secondary"
                  onClick={loadProducts}
                  disabled={busy === "products"}
                >
                  {busy === "products" ? <Spinner size="sm" /> : "Refresh"}
                </Button>
              </Card.Header>

              <Card.Body className="bg-body-tertiary border-bottom">
                <Row className="g-2">
                  <Col xs={12}>
                    <Form.Control
                      placeholder="Product name"
                      value={form.name}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                    />
                  </Col>
                  <Col xs={12} sm={5}>
                    <Form.Control
                      placeholder="Category"
                      value={form.category}
                      onChange={(e) => setForm({ ...form, category: e.target.value })}
                    />
                  </Col>
                  <Col xs={5} sm={3}>
                    <Form.Control
                      placeholder="Qty"
                      inputMode="numeric"
                      value={form.quantity}
                      onChange={(e) => setForm({ ...form, quantity: e.target.value })}
                    />
                  </Col>
                  <Col xs={7} sm={4} className="d-grid">
                    <Button
                      variant="warning"
                      className="fw-semibold"
                      onClick={createProduct}
                      disabled={busy === "create"}
                    >
                      {busy === "create" ? <Spinner size="sm" /> : "Add to stock"}
                    </Button>
                  </Col>
                </Row>
              </Card.Body>

              <ListGroup variant="flush">
                {products.length === 0 && (
                  <ListGroup.Item className="text-center text-secondary py-4">
                    No products yet. Add the first one above.
                  </ListGroup.Item>
                )}
                {products.map((p) => (
                  <ListGroup.Item
                    key={p.pk}
                    className="d-flex align-items-center justify-content-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="fw-semibold text-truncate">{p.name}</div>
                      <div className="small text-secondary font-monospace">
                        {p.category} · {String(p.pk).slice(0, 8)}…
                      </div>
                    </div>
                    <Stack direction="horizontal" gap={2}>
                      <Badge bg="light" text="dark" className="border">
                        {p.quantity} pcs
                      </Badge>
                      <InputGroup size="sm" style={{ width: 110 }}>
                        <Button
                          variant="outline-dark"
                          onClick={() => setQty(p.pk, (cart[p.pk] || 0) - 1)}
                          aria-label={`Decrease ${p.name}`}
                        >
                          −
                        </Button>
                        <Form.Control
                          readOnly
                          className="text-center"
                          value={cart[p.pk] || 0}
                          aria-label={`Order quantity for ${p.name}`}
                        />
                        <Button
                          variant="dark"
                          onClick={() => setQty(p.pk, (cart[p.pk] || 0) + 1)}
                          aria-label={`Add ${p.name} to order`}
                        >
                          +
                        </Button>
                      </InputGroup>
                    </Stack>
                  </ListGroup.Item>
                ))}
              </ListGroup>
            </Card>
          </Col>

          {/* ------------------------------------------------- Orders */}
          <Col xs={12} lg={6}>
            <Card className="shadow-sm">
              <Card.Header className="d-flex justify-content-between align-items-center">
                <span className="fw-bold">Orders</span>
                <Button
                  size="sm"
                  variant="outline-secondary"
                  onClick={loadOrders}
                  disabled={busy === "orders"}
                >
                  {busy === "orders" ? <Spinner size="sm" /> : "Refresh"}
                </Button>
              </Card.Header>

              <Card.Body className="bg-body-tertiary border-bottom d-flex justify-content-between align-items-center">
                <span className="small text-secondary">
                  {cartCount > 0
                    ? `${cartCount} pcs across ${Object.keys(cart).length} product(s)`
                    : "Pick quantities with +/− in the stock list"}
                </span>
                <Button
                  variant="warning"
                  className="fw-semibold"
                  onClick={publishOrder}
                  disabled={busy === "publish" || cartCount === 0}
                >
                  {busy === "publish" ? <Spinner size="sm" /> : "Send order →"}
                </Button>
              </Card.Body>

              <ListGroup variant="flush">
                {orders.length === 0 && (
                  <ListGroup.Item className="text-center text-secondary py-4">
                    No orders yet. The first one will show up here after the queue
                    processes it.
                  </ListGroup.Item>
                )}
                {orders.map((o) => {
                  let items: OrderItem[] = [];
                  try {
                    items =
                      typeof o.items === "string" ? JSON.parse(o.items) : o.items || [];
                  } catch {}
                  return (
                    <ListGroup.Item key={o.pk}>
                      <div className="d-flex justify-content-between align-items-center">
                        <span className="font-monospace fw-semibold">
                          #{String(o.pk).slice(0, 8)}
                        </span>
                        <StatusBadge status={o.status} />
                      </div>
                      <div className="small text-secondary">
                        {items
                          .map((it) => `${it.quantity} × ${productName(it.product_id)}`)
                          .join(" · ")}
                        {o.reason ? ` — ${o.reason}` : ""}
                      </div>
                      <div className="small text-secondary">
                        {o.createdAt ? new Date(o.createdAt).toLocaleString("en-GB") : ""}
                      </div>
                    </ListGroup.Item>
                  );
                })}
              </ListGroup>
            </Card>
          </Col>
        </Row>
      </Container>

      <ToastContainer position="bottom-center" className="mb-3">
        <Toast
          show={!!notice}
          onClose={() => setNotice(null)}
          delay={5000}
          autohide
          bg={notice?.variant}
        >
          <Toast.Body className={notice?.variant === "warning" ? "" : "text-white"}>
            {notice?.text}
          </Toast.Body>
        </Toast>
      </ToastContainer>
    </div>
  );
}