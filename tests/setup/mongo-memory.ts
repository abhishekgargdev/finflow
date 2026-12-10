import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';

let memoryServer: MongoMemoryServer | null = null;

/**
 * Starts an isolated in-memory MongoDB instance and connects Mongoose
 * for repository and service integration tests.
 */
export async function connectTestMongo(): Promise<string> {
  if (mongoose.connection.readyState === mongoose.ConnectionStates.connected && memoryServer) {
    return memoryServer.getUri();
  }

  memoryServer = await MongoMemoryServer.create({
    instance: { dbName: 'finflow_test' },
  });
  const uri = memoryServer.getUri();
  await mongoose.connect(uri, { dbName: 'finflow_test' });
  return uri;
}

/**
 * Drops all documents across every Mongoose collection between tests
 * without tearing down the in-memory mongod process.
 */
export async function clearTestMongo(): Promise<void> {
  if (mongoose.connection.readyState !== mongoose.ConnectionStates.connected) return;
  const collections = mongoose.connection.collections;
  await Promise.all(Object.values(collections).map((collection) => collection.deleteMany({})));
}

/**
 * Disconnects Mongoose and stops the in-memory MongoDB process cleanly.
 */
export async function disconnectTestMongo(): Promise<void> {
  if (mongoose.connection.readyState !== mongoose.ConnectionStates.disconnected) {
    await mongoose.disconnect();
  }
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
}
