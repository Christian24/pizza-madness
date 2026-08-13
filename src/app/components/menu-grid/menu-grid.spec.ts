import { ComponentFixture, TestBed } from '@angular/core/testing';

import { MenuGridComponent } from './menu-grid';

describe('MenuGridComponent', () => {
  let component: MenuGridComponent;
  let fixture: ComponentFixture<MenuGridComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MenuGridComponent]
    })
    .compileComponents();

    fixture = TestBed.createComponent(MenuGridComponent);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
