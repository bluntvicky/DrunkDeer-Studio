// Discovery needs only the USB collection identifiers. Load drivers on demand.
const nuc = Object.freeze({vendorId:0x0416, productId:0xb23c, usagePage:0xff1b, usage:0x91})
const optical = Object.freeze({vendorId:0x2ea8, productId:0x2125, usagePage:0xff00, usage:0})
export const zet = Object.freeze([nuc, optical])
export const cidoo=[{vendorId:0x320f,productId:0x5055,usagePage:0xff60,usage:0x61}]
const alu = {vendorId:0x342d, usagePage:0xff01, usage:1}
const one = {vendorId:0x1a2c, usagePage:0xff00, usage:2}
export const darkproject = Object.freeze([
  {...alu,productId:0xe40f}, {...alu,productId:0xe410},
  {...one,productId:0x1514}, {...one,productId:0x1513}
].map(Object.freeze))
