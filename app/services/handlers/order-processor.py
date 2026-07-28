import json
import os
import uuid
from datetime import datetime, timezone

import boto3

dynamodb = boto3.resource("dynamodb")
products_table = dynamodb.Table(os.environ["PRODUCTS_TABLE"])
orders_table = dynamodb.Table(os.environ["ORDERS_TABLE"])


def handler(event, context):
    failed = []

    for record in event["Records"]:
        message_id = record["messageId"]
        try:
            order = json.loads(record["body"])
            process(order)
        except Exception as exc:
            print(f"Failed to process {message_id}: {exc}")
            failed.append({"itemIdentifier": message_id})

    return {"batchItemFailures": failed}


def process(order: dict) -> None:
    order_id = order.get("order_id") or str(uuid.uuid4())
    items = order.get("items", [])

    print(f"Processing order {order_id} with {len(items)} items")

    if not items:
        raise ValueError("Order has no items")

    for item in items:
        product = products_table.get_item(Key={"pk": item["product_id"]}).get("Item")

        if not product:
            raise ValueError(f"Product {item['product_id']} not found")

        if product["quantity"] < item["quantity"]:
            raise ValueError(f"Not enough stock for {product['name']}")


    for item in items:
        products_table.update_item(
            Key={"pk": item["product_id"]},
            UpdateExpression="SET quantity = quantity - :q",
            ExpressionAttributeValues={":q": item["quantity"]},
        )


    orders_table.put_item(
        Item={
            "pk": order_id,
            "status": "CONFIRMED",
            "items": json.dumps(items),
            "createdAt": datetime.now(timezone.utc).isoformat(),
        }
    )