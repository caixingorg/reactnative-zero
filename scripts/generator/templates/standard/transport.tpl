import {createAuthSessionStore} from '@/core/auth/auth-session-store';
import {createHttpClient} from '@/core/network/http-client';
import {createDefaultBackendAdapter} from '@/core/network/default-backend-adapter';
import {createRingBufferLogger} from '@/core/observability/observability';
import type {HttpTransportDriver} from '@/core/network/types';
import type {SecretStorageDriver,KeyValueStorageDriver} from '@/core/storage/types';
export function createTestRuntime({overrides}:{overrides:{secretStorage:SecretStorageDriver;keyValueStorage?:KeyValueStorageDriver;httpTransport:HttpTransportDriver}}){
 const authSessionStore=createAuthSessionStore(overrides);
 const httpClient=createHttpClient({authSessionStore,backendAdapter:createDefaultBackendAdapter(),getBaseUrl:()=>'https://app.example.com',logger:createRingBufferLogger(),httpTransport:overrides.httpTransport});
 return {authSessionStore,httpClient};
}
