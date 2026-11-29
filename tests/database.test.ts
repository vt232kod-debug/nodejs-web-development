import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { connectDB, disconnectDB } from '../src/config/database';

describe('connectDB', () => {
  let mongod: MongoMemoryServer;

  beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
  });

  afterAll(async () => {
    await mongod.stop();
  });

  beforeEach(() => {
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(async () => {
    jest.restoreAllMocks();
    mongoose.connection.removeAllListeners('error');
    mongoose.connection.removeAllListeners('disconnected');
  });

  it('throws when the connection string is not configured', async () => {
    await expect(connectDB('')).rejects.toThrow('MONGODB_URI is not defined');
  });

  it('reads the connection string from MONGODB_URI by default', async () => {
    process.env.MONGODB_URI = mongod.getUri('boardgames');

    await connectDB();

    expect(mongoose.connection.readyState).toBe(mongoose.ConnectionStates.connected);
    expect(mongoose.connection.name).toBe('boardgames');

    await disconnectDB();
    delete process.env.MONGODB_URI;
  });

  it('registers the error and disconnected event handlers', async () => {
    await connectDB(mongod.getUri());

    mongoose.connection.emit('error', new Error('boom'));
    await disconnectDB();

    expect(console.error).toHaveBeenCalledWith(
      "Помилка з'єднання з MongoDB:",
      'boom'
    );
    expect(console.warn).toHaveBeenCalledWith("З'єднання з MongoDB розірвано");
    expect(mongoose.connection.readyState).toBe(
      mongoose.ConnectionStates.disconnected
    );
  });
});
