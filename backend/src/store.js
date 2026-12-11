// Storage layer. Two backends with the same interface:
//  - DynamoDB (when TABLE_NAME is set): single table, pk = collection, sk = id
//  - Local JSON file (default): for running the demo on a laptop with no AWS setup
import fs from 'node:fs';
import path from 'node:path';

const COLLECTIONS = ['customers', 'orders', 'workers', 'messages', 'drafts', 'complaints', 'reviews', 'settings', 'activity'];

class FileStore {
  constructor(file) {
    this.file = file;
    this.data = null;
  }
  _load() {
    if (this.data) return;
    try {
      this.data = JSON.parse(fs.readFileSync(this.file, 'utf8'));
    } catch {
      this.data = {};
    }
    for (const c of COLLECTIONS) this.data[c] ??= {};
  }
  _save() {
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    fs.writeFileSync(this.file, JSON.stringify(this.data));
  }
  async list(coll) {
    this._load();
    return Object.values(this.data[coll] || {}).map((x) => structuredClone(x));
  }
  async get(coll, id) {
    this._load();
    const v = this.data[coll]?.[id];
    return v ? structuredClone(v) : null;
  }
  async put(coll, item) {
    this._load();
    this.data[coll][item.id] = structuredClone(item);
    this._save();
    return item;
  }
  async del(coll, id) {
    this._load();
    delete this.data[coll][id];
    this._save();
  }
  async clear() {
    this.data = {};
    for (const c of COLLECTIONS) this.data[c] = {};
    this._save();
  }
  kind() {
    return 'local-file';
  }
}

class DynamoStore {
  constructor(table) {
    this.table = table;
    this.ready = (async () => {
      const { DynamoDBClient } = await import('@aws-sdk/client-dynamodb');
      const lib = await import('@aws-sdk/lib-dynamodb');
      this.lib = lib;
      this.doc = lib.DynamoDBDocumentClient.from(new DynamoDBClient({}), {
        marshallOptions: { removeUndefinedValues: true, convertClassInstanceToMap: true },
      });
    })();
  }
  async list(coll) {
    await this.ready;
    const out = [];
    let ExclusiveStartKey;
    do {
      const r = await this.doc.send(
        new this.lib.QueryCommand({
          TableName: this.table,
          KeyConditionExpression: 'pk = :p',
          ExpressionAttributeValues: { ':p': coll },
          ExclusiveStartKey,
        })
      );
      for (const it of r.Items || []) out.push(it.data);
      ExclusiveStartKey = r.LastEvaluatedKey;
    } while (ExclusiveStartKey);
    return out;
  }
  async get(coll, id) {
    await this.ready;
    const r = await this.doc.send(new this.lib.GetCommand({ TableName: this.table, Key: { pk: coll, sk: id } }));
    return r.Item?.data ?? null;
  }
  async put(coll, item) {
    await this.ready;
    await this.doc.send(new this.lib.PutCommand({ TableName: this.table, Item: { pk: coll, sk: item.id, data: item } }));
    return item;
  }
  async del(coll, id) {
    await this.ready;
    await this.doc.send(new this.lib.DeleteCommand({ TableName: this.table, Key: { pk: coll, sk: id } }));
  }
  async clear() {
    await this.ready;
    for (const c of COLLECTIONS) {
      const items = await this.list(c);
      for (let i = 0; i < items.length; i += 25) {
        const chunk = items.slice(i, i + 25);
        await this.doc.send(
          new this.lib.BatchWriteCommand({
            RequestItems: { [this.table]: chunk.map((it) => ({ DeleteRequest: { Key: { pk: c, sk: it.id } } })) },
          })
        );
      }
    }
  }
  async putMany(coll, items) {
    await this.ready;
    for (let i = 0; i < items.length; i += 25) {
      const chunk = items.slice(i, i + 25);
      await this.doc.send(
        new this.lib.BatchWriteCommand({
          RequestItems: { [this.table]: chunk.map((it) => ({ PutRequest: { Item: { pk: coll, sk: it.id, data: it } } })) },
        })
      );
    }
  }
  kind() {
    return 'dynamodb';
  }
}

let store;
export function getStore() {
  if (store) return store;
  if (process.env.TABLE_NAME) store = new DynamoStore(process.env.TABLE_NAME);
  else store = new FileStore(process.env.DATA_FILE || path.resolve(process.cwd(), '.data/db.json'));
  return store;
}

export async function putMany(coll, items) {
  const s = getStore();
  if (s.putMany) return s.putMany(coll, items);
  for (const it of items) await s.put(coll, it);
}
