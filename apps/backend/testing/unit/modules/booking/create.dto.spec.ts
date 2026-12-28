import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { describe, expect, it } from 'vitest';
import {
  assertCreateBookingPayload,
  assertParticipantAddressRequirement,
  CreateBookingDto,
} from '../../../../src/modules/booking/create.dto.js';

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const participant = (slot: string) => ({
  fullName: 'Peserta NUN',
  dateOfBirth: '1998-05-12',
  nik: '3174010101980001',
  gender: 'FEMALE',
  phone: '081234567890',
  registeredAddress: 'Jl. Contoh Nomor 10, Bekasi',
  hikingBookingCode: '',
  checkoutParticipantSlotId: slot,
  healthNotes: null,
  emergencyContact: { name: 'Kontak Darurat', relationship: 'Orang Tua', phone: '081234567891' },
});
const valid = () => ({
  travelProductId: uuid(1),
  departureId: uuid(2),
  pricePackageId: uuid(3),
  meetingPointId: uuid(4),
  booker: { fullName: 'Pemesan NUN', email: 'pemesan@example.com', phone: '081234567890' },
  participantCount: 1,
  participants: [participant(uuid(5))],
  bookerAttestationVersion: 'NUN_WNI_GROUP_DATA_V1',
  addOns: [{ addOnId: uuid(6), quantity: 0 }],
  paymentPlan: 'FULL',
});

describe('CreateBookingDto', () => {
  it('accepts the documented V1 checkout payload and nested values', () => {
    const dto = plainToInstance(CreateBookingDto, valid());
    expect(validateSync(dto, { whitelist: true }).map((error) => error.property)).toEqual([]);
    expect(() => assertCreateBookingPayload(dto)).not.toThrow();
  });

  it('allows registered address to be omitted only when destination policy does not require it', () => {
    const input = valid();
    const firstParticipant = input.participants[0]!;
    const { registeredAddress, ...participantWithoutAddress } = firstParticipant;
    expect(registeredAddress).toBe('Jl. Contoh Nomor 10, Bekasi');
    const payload = { ...input, participants: [participantWithoutAddress] };
    const dto = plainToInstance(CreateBookingDto, payload);
    expect(validateSync(dto, { whitelist: true }).map((error) => error.property)).toEqual([]);
    expect(() => assertCreateBookingPayload(dto)).not.toThrow();
    expect(() => assertParticipantAddressRequirement(dto, false)).not.toThrow();
    expect(() => assertParticipantAddressRequirement(dto, true)).toThrowError();
  });

  it('allows the hiking permit code to be omitted until NUN completes destination registration', () => {
    const input = valid();
    const firstParticipant = input.participants[0]!;
    const { hikingBookingCode, ...participantWithoutPermitCode } = firstParticipant;
    expect(hikingBookingCode).toBe('');
    const payload = { ...input, participants: [participantWithoutPermitCode] };
    const dto = plainToInstance(CreateBookingDto, payload);
    expect(validateSync(dto, { whitelist: true }).map((error) => error.property)).toEqual([]);
    expect(() => assertCreateBookingPayload(dto)).not.toThrow();
  });

  it('rejects malformed NIK, non-WNI gender codes, and invalid contact numbers', () => {
    const input = valid();
    input.participants[0]!.nik = '123';
    input.participants[0]!.gender = 'OTHER';
    input.participants[0]!.phone = 'not-a-phone';
    const errors = validateSync(plainToInstance(CreateBookingDto, input), { whitelist: true });
    expect(errors.some((error) => error.property === 'participants')).toBe(true);
  });

  it('requires participantCount to match the immutable slot list', () => {
    const input = valid();
    input.participantCount = 2;
    const dto = plainToInstance(CreateBookingDto, input);
    expect(() => assertCreateBookingPayload(dto)).toThrowError();
  });

  it('rejects duplicate checkout slots and duplicate Add-on selections', () => {
    const input = valid();
    input.participants.push(participant(uuid(5)));
    input.participantCount = 2;
    input.addOns!.push({ addOnId: uuid(6), quantity: 1 });
    const dto = plainToInstance(CreateBookingDto, input);
    expect(() => assertCreateBookingPayload(dto)).toThrowError();
  });

  it('requires the current explicit WNI group attestation version', () => {
    const input = valid();
    input.bookerAttestationVersion = 'BOOKER_CHECKOUT_V1';
    const dto = plainToInstance(CreateBookingDto, input);
    expect(
      validateSync(dto, { whitelist: true }).some(
        (error) => error.property === 'bookerAttestationVersion',
      ),
    ).toBe(true);
    expect(() => assertCreateBookingPayload(dto)).toThrowError();
  });

  it('rejects a missing Booker attestation version', () => {
    const input = valid();
    const { bookerAttestationVersion, ...payload } = input;
    expect(bookerAttestationVersion).toBe('NUN_WNI_GROUP_DATA_V1');
    const dto = plainToInstance(CreateBookingDto, payload);
    expect(
      validateSync(dto, { whitelist: true }).some(
        (error) => error.property === 'bookerAttestationVersion',
      ),
    ).toBe(true);
  });
});
