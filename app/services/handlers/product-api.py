import json
import os
import uuid
from datetime import datetime, timezone
from decimal import Decimal

import boto3

dynamodb = boto3.resource("dynamodb")
table = dynamodb.Table(os.environ["PRODUCTS_TABLE"])

def create_product(event, context):
    try:
        payload = json.loads(event.get("body") or "{}")
    except json.JSONDecodeError:
        return _response(400, {"error": "Not valid"})

    try:
        quantity = int(payload["quantity"])
        if quantity < 0:
            raise ValueError
    except (KeyError, ValueError, TypeError):
        return _response(400, {"error": "quantity must be an integer >= 0"})

    item = {
        "pk": str(uuid.uuid4()),
        "name": str(payload["name"]),
        "category": str(payload["category"]),
        "quantity": quantity,
        "createdAt": datetime.now(timezone.utc).isoformat(),
    }

    table.put_item(Item=item)

    return _response(201, {"message": "Product created", "product": item})



def _response(status_code, body):
    return {
        "statusCode": status_code,
        "headers": {"Content-Type": "application/json"},
        "body": json.dumps(body, ensure_ascii=False, default=_decimal_default),
    }


def _decimal_default(obj):
    # DynamoDB resource returns numbers as Decimal, which json.dumps can't serialize
    if isinstance(obj, Decimal):
        return int(obj) if obj % 1 == 0 else float(obj)
    raise TypeError


def list_products(event, context):
    result = table.scan()
    items = result["Items"]

    # Scan returns max 1MB per call - follow pagination for larger tables
    while "LastEvaluatedKey" in result:
        result = table.scan(ExclusiveStartKey=result["LastEvaluatedKey"])
        items.extend(result["Items"])

    return _response(200, {"count": len(items), "products": items})