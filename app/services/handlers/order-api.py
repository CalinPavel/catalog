import json
import os
import uuid
from decimal import Decimal

import boto3

sqs = boto3.client("sqs")
dynamodb = boto3.resource("dynamodb")

QUEUE_URL = os.environ["ORDERS_QUEUE_URL"]
orders_table = dynamodb.Table(os.environ["ORDERS_TABLE"])


def handler(event, context):
    body = json.loads(event.get("body") or "{}")

    if "items" not in body:
        return {
            "statusCode": 400,
            "body": json.dumps({"error": "Missing 'items' field"}),
        }

    order = {
        "order_id": str(uuid.uuid4()),
        "items": body["items"],
    }

    response = sqs.send_message(
        QueueUrl=QUEUE_URL,
        MessageBody=json.dumps(order),
        MessageAttributes={
            "source": {"DataType": "String", "StringValue": "api"},
        },
    )

    return {
        "statusCode": 202,
        "headers": {"Content-Type": "application/json"},
        "body": json.dumps({
            "order_id": order["order_id"],
            "message_id": response["MessageId"],
            "status": "queued",
        }),
    }

def _decimal_default(obj):
    if isinstance(obj, Decimal):
        return int(obj) if obj % 1 == 0 else float(obj)
    raise TypeError


def list_orders(event, context):
    result = orders_table.scan()
    items = result["Items"]

    while "LastEvaluatedKey" in result:
        result = orders_table.scan(ExclusiveStartKey=result["LastEvaluatedKey"])
        items.extend(result["Items"])

    return {
        "statusCode": 200,
        "headers": {"Content-Type": "application/json"},
        "body": json.dumps(
            {"count": len(items), "orders": items},
            ensure_ascii=False,
            default=_decimal_default,
        ),
    }

