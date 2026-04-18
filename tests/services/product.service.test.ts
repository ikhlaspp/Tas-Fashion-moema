import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as productService from '@/services/product.service';
import * as productRepo from '@/services/database/product.repository';
import * as storageService from '@/services/storage.service';
import type { Product } from '@/lib/types';

// Mock dependencies - but we'll use vi.importActual for pure functions
vi.mock('@/services/database/product.repository');
vi.mock('@/services/storage.service');

// For pure functions (no side effects), import the actual implementation
let extractSharedModelFields: (variants: Product[]) => { sku: string; dimensions: string; category: string | null; description: string | null } | null;

describe('Product Service Integration Tests', () => {
  const mockFile = new File([''], 'test.jpg', { type: 'image/jpeg' });
  
  const mockInput: productService.CreateProductInput = {
    name: 'Joanna Gray Tote',
    baseName: 'Joanna',
    sku: 'Y1886',
    color: 'Gray',
    dimensions: '45x45cm',
    description: 'Luxury tote',
    category: 'Totes',
    price: 1500000,
    stock: 10,
    images: [mockFile],
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('createProduct', () => {
    it('should upload images and create product in DB', async () => {
      // Arrange
      const mockImageUrls = ['https://supa.com/img1.jpg'];
      vi.mocked(storageService.uploadProductImages).mockResolvedValue(mockImageUrls);
      
      const mockCreatedProduct = {
        id: 'prod-1',
        ...mockInput,
        images: mockImageUrls,
        createdAt: '2023-01-01',
        updatedAt: '2023-01-01'
      };
      // @ts-expect-error - ignoring type mismatch for simplicity in mock
      vi.mocked(productRepo.createProduct).mockResolvedValue(mockCreatedProduct);

      // Act
      const result = await productService.createProduct(mockInput);

      // Assert
      expect(storageService.uploadProductImages).toHaveBeenCalledWith([mockFile], mockInput.baseName, mockInput.color);
      expect(productRepo.createProduct).toHaveBeenCalledWith({
        name: mockInput.name,
        baseName: mockInput.baseName,
        slug: 'joanna-gray-tote', // auto-generated from name
        sku: mockInput.sku,
        color: mockInput.color,
        dimensions: mockInput.dimensions,
        category: mockInput.category,
        description: mockInput.description,
        price: mockInput.price,
        stock: mockInput.stock,
        images: mockImageUrls,
        is_archived: false
      });
      expect(result).toEqual(mockCreatedProduct);
    });

    it('should always auto-generate slug from name', async () => {
        // Arrange
        vi.mocked(storageService.uploadProductImages).mockResolvedValue([]);
        vi.mocked(productRepo.createProduct).mockResolvedValue({} as ReturnType<typeof productRepo.createProduct> extends Promise<infer T> ? T : never);
  
        // Act
        await productService.createProduct(mockInput);
  
        // Assert
        expect(productRepo.createProduct).toHaveBeenCalledWith(expect.objectContaining({
          slug: 'joanna-gray-tote' // slugified from name
        }));
      });

    it('should reject product creation without images', async () => {
      await expect(
        productService.createProduct({
          ...mockInput,
          images: [],
        })
      ).rejects.toThrow('At least one product image is required');

      expect(storageService.uploadProductImages).not.toHaveBeenCalled();
      expect(productRepo.createProduct).not.toHaveBeenCalled();
    });

    it('should reject product creation when slug cannot be generated', async () => {
      await expect(
        productService.createProduct({
          ...mockInput,
          name: '!!!',
        })
      ).rejects.toThrow('valid slug');

      expect(storageService.uploadProductImages).not.toHaveBeenCalled();
      expect(productRepo.createProduct).not.toHaveBeenCalled();
    });
  });

  describe('createProductVariants', () => {
    beforeEach(() => {
      vi.resetAllMocks();
      vi.mocked(storageService.uploadProductImages).mockResolvedValue(["https://x/1.webp"]);
      vi.mocked(productRepo.createProduct).mockImplementation(async (p) => ({
        ...p, id: "id", createdAt: "", updatedAt: "",
      } as never));
      vi.mocked(productRepo.getVariantsByBaseName).mockResolvedValue([]);
    });

    it("creates one DB row per variant sharing model-level fields", async () => {
      const fakeFile = new File(["x"], "x.webp", { type: "image/webp" });
      await productService.createProductVariants({
        baseName: "Athena",
        sku: "Y2001",
        dimensions: "30 cm x 20 cm",
        category: "Totes",
        description: "A premium tote.",
        variants: [
          { color: "Gray",  price: 1500000, stock: 5, images: [fakeFile] },
          { color: "Black", price: 1500000, stock: 3, images: [fakeFile] },
        ],
      });
      expect(productRepo.createProduct).toHaveBeenCalledTimes(2);
      const firstArg = vi.mocked(productRepo.createProduct).mock.calls[0][0];
      const secondArg = vi.mocked(productRepo.createProduct).mock.calls[1][0];
      expect(firstArg.baseName).toBe("Athena");
      expect(firstArg.color).toBe("Gray");
      expect(secondArg.color).toBe("Black");
      expect(firstArg.dimensions).toBe(secondArg.dimensions);
    });

    it("rejects if variants array is empty", async () => {
      await expect(
        productService.createProductVariants({
          baseName: "Athena", sku: "Y2001", dimensions: "x", category: null,
          description: "d", variants: [],
        })
      ).rejects.toThrow(/at least one variant/i);
    });

    it("suffixes sku with color code for each variant", async () => {
      const f = new File(["x"], "x.webp");
      vi.mocked(productRepo.getVariantsByBaseName).mockResolvedValue([]);
      await productService.createProductVariants({
        baseName: "Athena", sku: "Y2001", dimensions: "x", category: null, description: "d",
        variants: [
          { color: "Gray", price: 1, stock: 1, images: [f] },
          { color: "Black", price: 1, stock: 1, images: [f] },
        ],
      });
      const calls = vi.mocked(productRepo.createProduct).mock.calls;
      expect(calls[0][0].sku).toBe("Y2001-GRY");
      expect(calls[1][0].sku).toBe("Y2001-BLK");
    });

    it("rejects duplicate colors in the same submit", async () => {
      const f = new File(["x"], "x.webp");
      await expect(
        productService.createProductVariants({
          baseName: "Athena", sku: "Y2001", dimensions: "x", category: null,
          description: "d",
          variants: [
            { color: "Gray", price: 1, stock: 1, images: [f] },
            { color: "Gray", price: 1, stock: 1, images: [f] },
          ],
        })
      ).rejects.toThrow(/duplicate color/i);
    });
  });

  describe("createProductVariants consistency guard", () => {
    beforeEach(() => {
      vi.resetAllMocks();
      vi.mocked(storageService.uploadProductImages).mockResolvedValue(["https://x/1.webp"]);
      vi.mocked(productRepo.createProduct).mockImplementation(async (p) => ({
        ...p, id: "id", createdAt: "", updatedAt: "",
      } as never));
      // Default: no existing variants
      vi.mocked(productRepo.getVariantsByBaseName).mockResolvedValue([]);
    });

    it("rejects when baseName exists with different dimensions", async () => {
      vi.mocked(productRepo.getVariantsByBaseName).mockResolvedValue([
        {
          id: "x", baseName: "Athena", name: "Athena Gray", slug: "athena-gray",
          sku: "Y2001", dimensions: "ORIGINAL-DIMS", category: "Totes",
          description: "d", color: "Gray", price: 100, stock: 5,
          images: [], is_archived: false, createdAt: "", updatedAt: "",
        },
      ] as never);
      const f = new File(["x"], "x.webp");
      await expect(
        productService.createProductVariants({
          baseName: "Athena", sku: "Y2001", dimensions: "DIFFERENT-DIMS",
          category: "Totes", description: "d",
          variants: [{ color: "Black", price: 1, stock: 1, images: [f] }],
        })
      ).rejects.toThrow(/does not match existing/i);
    });

    it("rejects when color already exists for baseName", async () => {
      vi.mocked(productRepo.getVariantsByBaseName).mockResolvedValue([
        {
          id: "x", baseName: "Athena", name: "Athena Gray", slug: "athena-gray",
          sku: "Y2001", dimensions: "30", category: "Totes",
          description: "d", color: "Gray", price: 100, stock: 5,
          images: [], is_archived: false, createdAt: "", updatedAt: "",
        },
      ] as never);
      const f = new File(["x"], "x.webp");
      await expect(
        productService.createProductVariants({
          baseName: "Athena", sku: "Y2001", dimensions: "30",
          category: "Totes", description: "d",
          variants: [{ color: "Gray", price: 1, stock: 1, images: [f] }],
        })
      ).rejects.toThrow(/already exists/i);
    });
  });

  describe('updateProduct', () => {
    const existingProduct = {
        id: 'prod-1',
        name: 'Old Name',
        baseName: 'Old Base',
        sku: 'OLD-SKU',
        color: 'Old Color',
        dimensions: '10x10',
        description: 'Old Desc',
        price: 1000,
        stock: 5,
        slug: 'old-slug',
        images: ['old-img-1.jpg', 'old-img-2.jpg'],
        createdAt: 'date',
        updatedAt: 'date',
        is_archived: false,
        category: null,
    };

    it('should throw error if product not found', async () => {
        vi.mocked(productRepo.getProductById).mockResolvedValue(null);

        await expect(productService.updateProduct({ id: 'prod-1' }))
            .rejects
            .toThrow('Product not found');
    });

    it('should handle image updates (delete removed, upload new)', async () => {
        // Arrange
        vi.mocked(productRepo.getProductById).mockResolvedValue(existingProduct);
        vi.mocked(storageService.uploadProductImages).mockResolvedValue(['new-img.jpg']);
        
        const updateInput: productService.UpdateProductInput = {
            id: 'prod-1',
            name: 'New Name',
            existingImages: ['old-img-1.jpg'], // 'old-img-2.jpg' is removed
            images: [mockFile] // New file added
        };

        // Act
        await productService.updateProduct(updateInput);

        // Assert
        // 1. Check deletion of removed image
        expect(storageService.deleteProductImages).toHaveBeenCalledWith(['old-img-2.jpg']);
        
        // 2. Check upload of new image
        expect(storageService.uploadProductImages).toHaveBeenCalledWith([mockFile], existingProduct.baseName, existingProduct.color, 1);

        // 3. Check DB update with merged images
        expect(productRepo.updateProduct).toHaveBeenCalledWith('prod-1', expect.objectContaining({
            name: 'New Name',
            images: ['old-img-1.jpg', 'new-img.jpg']
        }));
    });

    it('should reject updates that remove all images', async () => {
        vi.mocked(productRepo.getProductById).mockResolvedValue(existingProduct);

        await expect(
          productService.updateProduct({
            id: 'prod-1',
            existingImages: [],
          })
        ).rejects.toThrow('At least one product image is required');

        expect(productRepo.updateProduct).not.toHaveBeenCalled();
    });
  });
});

describe('extractSharedModelFields', () => {
  beforeEach(async () => {
    const actual = await vi.importActual<typeof import('@/services/database/product.repository')>('@/services/database/product.repository');
    extractSharedModelFields = actual.extractSharedModelFields;
  });

  it('returns the first variant\'s shared fields', () => {
    const variants = [
      {
        id: '1', baseName: 'Athena', name: 'Athena Gray', slug: 'athena-gray',
        sku: 'Y1', dimensions: '30', category: 'Totes', description: 'd',
        color: 'Gray', price: 100, stock: 5, images: [], is_archived: false,
        createdAt: '', updatedAt: '',
      },
      {
        id: '2', baseName: 'Athena', name: 'Athena Black', slug: 'athena-black',
        sku: 'Y1', dimensions: '30', category: 'Totes', description: 'd',
        color: 'Black', price: 100, stock: 3, images: [], is_archived: false,
        createdAt: '', updatedAt: '',
      },
    ] as Product[];
    expect(extractSharedModelFields(variants)).toEqual({
      sku: 'Y1', dimensions: '30', category: 'Totes', description: 'd',
    });
  });

  it('returns null if no variants', () => {
    expect(extractSharedModelFields([])).toBeNull();
  });
});
