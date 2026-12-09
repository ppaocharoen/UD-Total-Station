"""ทิศมองรูปด้าน: look = [lx, ly] (ทิศที่ผู้มองหันไป · drawing.elevations / default_elevations)
พิกัดบนแผ่น: u = ระยะไปทางขวามือผู้มอง (x·ly − y·lx) · v = z · d = ความลึกจากผู้มอง (x·lx + y·ly · มาก = ไกล)
ท12: 1 look (0,1) u = x · 2 look (1,0) u = −y (C ซ้าย A ขวา) · 3 look (0,−1) u = −x · 4 look (−1,0) u = y"""
import math


class View:
    def __init__(self, look):
        lx, ly = look; n = math.hypot(lx, ly); self.lx, self.ly = lx / n, ly / n

    def u(self, x, y): return x * self.ly - y * self.lx
    def d(self, x, y): return x * self.lx + y * self.ly
    def p(self, x, y, z): return (self.u(x, y), z, self.d(x, y))
    def faces_viewer(self, nx, ny, nz=0.0):
        """เวกเตอร์ตั้งฉากผิว (ออกนอก) หันหาผู้มอง (ผู้มองอยู่ทาง −look)"""
        return -(nx * self.lx + ny * self.ly) > 1e-6
