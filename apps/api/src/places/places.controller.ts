import { Controller, Get, Inject, Query } from '@nestjs/common';
import { Public } from '../auth/metadata.js';
import { PlacesService } from './places.service.js';

/** Address search for signed-in staff: customer forms and the zone editor. */
@Controller('ops/places')
export class StaffPlacesController {
  constructor(@Inject(PlacesService) private readonly places: PlacesService) {}

  @Get('search')
  search(@Query() query: Record<string, unknown>) {
    return this.places.search(query);
  }

  @Get('spot')
  spot(@Query() query: Record<string, unknown>) {
    return this.places.spot(query);
  }

  @Get('reverse')
  reverse(@Query() query: Record<string, unknown>) {
    return this.places.addressAt(query);
  }

  /** A pasted Google Maps link or coordinates, for example a pin someone shared on WhatsApp. */
  @Get('link')
  link(@Query() query: Record<string, unknown>) {
    return this.places.fromLink(query);
  }
}

/** Address search in the customer app, also while joining before there is an account. Limited per address in http/limit.ts. */
@Controller('places')
export class PublicPlacesController {
  constructor(@Inject(PlacesService) private readonly places: PlacesService) {}

  @Public()
  @Get('search')
  search(@Query() query: Record<string, unknown>) {
    return this.places.search(query);
  }

  @Public()
  @Get('spot')
  spot(@Query() query: Record<string, unknown>) {
    return this.places.spot(query);
  }

  @Public()
  @Get('reverse')
  reverse(@Query() query: Record<string, unknown>) {
    return this.places.addressAt(query);
  }
}
