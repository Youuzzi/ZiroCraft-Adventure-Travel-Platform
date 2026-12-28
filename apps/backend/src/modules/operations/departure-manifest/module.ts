import { Module } from "@nestjs/common";
import { IdentityAccessModule } from "../../identity-access/identity-access.module.js";
import { WhatsAppModule } from "../../whatsapp/whatsapp.module.js";
import { DepartureManifestController } from "./controller.js";
import { DepartureManifestService } from "./service.js";

@Module({
  imports: [IdentityAccessModule, WhatsAppModule],
  controllers: [DepartureManifestController],
  providers: [DepartureManifestService],
})
export class DepartureManifestModule {}
